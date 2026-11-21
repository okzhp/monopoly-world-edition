import { writeFileSync } from 'node:fs';
import { MonopolyEngine, CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from '@monopoly/core';
import { LocalAIAgent } from '../src/ai/LocalAI.ts';

const args=process.argv.slice(2),option=(key:string,fallback:string)=>{const i=args.indexOf(key);return i<0?fallback:args[i+1];};
const games=Number(option('--games','10000')),output=option('--out','tmp/balance-results.json');
if(!Number.isInteger(games)||games<1)throw new Error('--games must be a positive integer');
const cohorts=[{name:'4人默认',n:4,auction:false,trade:false,team:false},{name:'4人拍卖交易',n:4,auction:true,trade:true,team:false},{name:'2人默认',n:2,auction:false,trade:false,team:false},{name:'2v2拍卖',n:4,auction:true,trade:false,team:true}];
const stats=cohorts.map(c=>({...c,games:0,finished:0,limited:0,stalled:0,firstBankruptcy:[] as number[],rounds:[] as number[],wins:[0,0,0,0],bankruptcies:0,cardBankruptcies:0,decisions:0,decisionMs:0,decisionMaxMs:0}));
const start=performance.now();
for(let game=0;game<games;game++){
  const index=game%4,s=stats[index];s.games++;
  let seed=(0x72f61a+Math.floor(game/4)*7919+index*104729)>>>0;
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const engine=new MonopolyEngine(Array.from({length:s.n},(_,i)=>({id:`p${i+1}`,name:`P${i+1}`,isAI:true})),{victoryCondition:'MAX_TURNS',maxTurnLimit:120,mandatoryAuction:s.auction,allowTrading:s.trade,gameMode:s.team?'TEAM_2V2':'FREE_FOR_ALL'},rng);
  let first=0,chargeSource='';
  const originalCharge=(engine as any).chargePlayerMoney;
  (engine as any).chargePlayerMoney=function(...values:any[]){const old=chargeSource;chargeSource=values[3];try{return originalCharge.apply(this,values);}finally{chargeSource=old;}};
  engine.on(e=>{if(e.type==='BANKRUPT'){if(!first)first=engine.getCurrentRound();s.bankruptcies++;if(chargeSource==='CARD'||engine.getDebtState()?.source==='CARD')s.cardBankruptcies++;}});
  engine.start();
  let actions=0;
  while(!engine.isGameOver()&&actions++<40000){
    const before=performance.now();const acted=LocalAIAgent.executeStep(engine);const elapsed=performance.now()-before;s.decisionMs+=elapsed;s.decisionMaxMs=Math.max(s.decisionMaxMs,elapsed);s.decisions++;
    if(!acted){s.stalled++;break;}
    // The harness consumes telemetry immediately; bound retained log memory only.
    if(actions%200===0)(engine as any).eventHistory.length=0;
  }
  if(!engine.isGameOver()){if(actions>=40000)s.stalled++;}
  else {s.finished++;s.rounds.push(Math.min(engine.getCurrentRound(),120));const alive=engine.getActivePlayers();const natural=s.team?new Set(alive.map(p=>p.teamId)).size<=1:alive.length<=1;if(!natural)s.limited++;const winner=engine.getWinner();if(winner)s.wins[Number(winner.id.slice(1))-1]++;}
  if(first)s.firstBankruptcy.push(first);
  if((game+1)%1000===0)console.log(`${game+1}/${games} games, ${((performance.now()-start)/1000).toFixed(1)}s`);
}
const average=(v:number[])=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
const deck=(cards:typeof CHANCE_CARDS)=>({cards:cards.length,bankIn:cards.filter(c=>c.action==='COLLECT_MONEY').reduce((s,c)=>s+(c.amount??0),0),bankOut:cards.filter(c=>c.action==='PAY_MONEY').reduce((s,c)=>s+(c.amount??0),0),transfers:cards.filter(c=>c.action==='PAY_TO_PLAYERS'||c.action==='COLLECT_FROM_PLAYERS').map(c=>({id:c.id,perPlayer:c.amount})),repairs:cards.filter(c=>c.action==='PROPERTY_REPAIRS').map(c=>({id:c.id,house:c.houseAmount,hotel:c.hotelAmount}))});
const report={label:option('--label','candidate'),seed:'0x72f61a + paired index * 7919 + cohort * 104729',roundLimit:120,totalGames:games,seconds:(performance.now()-start)/1000,cohorts:stats.map(s=>({...s,firstBankruptcy:undefined,rounds:undefined,avgFirstBankruptcy:average(s.firstBankruptcy),gamesWithBankruptcy:s.firstBankruptcy.length,avgRounds:average(s.rounds),decisionMeanMs:s.decisionMs/s.decisions})),decks:{chance:deck(CHANCE_CARDS),chest:deck(COMMUNITY_CHEST_CARDS)}};
writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify(report.cohorts.map(c=>({name:c.name,games:c.games,finished:c.finished,limited:c.limited,stalled:c.stalled,first:c.avgFirstBankruptcy,rounds:c.avgRounds,decisionMeanMs:c.decisionMeanMs})),null,2));
if(stats.some(s=>s.stalled>0||s.finished!==s.games))process.exitCode=1;
