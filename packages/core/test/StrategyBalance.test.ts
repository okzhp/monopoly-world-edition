import assert from 'node:assert/strict';
import { MonopolyEngine, MonopolyAI, cashBuffer, propertyMultiplier, CHANCE_CARDS, COMMUNITY_CHEST_CARDS, getTile, type AIView } from '../dist/index.js';

const make=(team=false)=>{const e=new MonopolyEngine(Array.from({length:4},(_,i)=>({id:`p${i+1}`,name:`P${i+1}`,isAI:true})),{gameMode:team?'TEAM_2V2':'FREE_FOR_ALL',allowTrading:true},()=>.42);e.start();return e;};
const own=(e:MonopolyEngine,p:string,id:number,houses=0,mortgaged=false)=>{e.getPlayer(p)!.properties.push(id);Object.assign(e.getTileRuntime(id),{ownerId:p,houses,isMortgaged:mortgaged});};
const view=(e:MonopolyEngine):AIView=>({players:e.getAllPlayers(),tiles:e.getAllTileRuntimes(),config:e.config});

// Dynamic reserves reflect enemy rents; completing and denying sets carry different premiums.
{
  const e=make(),p=e.getPlayer('p1')!;
  const ordinary=propertyMultiplier(view(e),p,3);
  own(e,'p1',1);assert.ok(propertyMultiplier(view(e),p,3)>ordinary);
  const b=make();own(b,'p2',1);assert.ok(propertyMultiplier(view(b),b.getPlayer('p1')!,3)>ordinary);
  own(e,'p2',39,5);
  assert.ok(cashBuffer(view(e),p)>=e.calculateRent(39).finalRent,'Reserve protects against average hostile rent');
}
// A teammate already leading an auction must not be outbid.
{
  const e=make(true);e.startAuction(6);
  Object.assign(e.getAuctionState()!,{highestBidderId:'p1',highestBid:100_000,currentBidderId:'p3'});
  assert.equal(MonopolyAI.executeStep(e),true);
  assert.equal(e.getAuctionState()?.highestBid??100_000,100_000);
  assert.ok(!e.getAuctionState()?.activeBidderIds.includes('p3'));
}
// Debt first mortgages a broken isolated deed; it does not dismantle an earning set.
{
  const e=make();own(e,'p1',1,1);own(e,'p1',3,1);own(e,'p1',6);own(e,'p2',8);
  e.getPlayer('p1')!.cash=0;(e as any).turnPhase='BANKRUPTCY_CLEARING';
  (e as any).pendingDebt={debtorId:'p1',creditorId:'BANK',amount:400_000,source:'CARD'};
  assert.equal(MonopolyAI.executeStep(e),true);
  assert.equal(e.getTileRuntime(6).isMortgaged,true);
  assert.equal(e.getTileRuntime(1).houses,1);
  MonopolyAI.executeStep(e);assert.equal(e.getTurnPhase(),'ACTIONS_ALLOWED');
  assert.equal(e.getPlayer('p1')!.cash,100_000,'Stops fundraising once debt is covered');
}
// Healthy liquidity restores mortgaged income; ordinary turns never raise cash by mortgage.
{
  const e=make();own(e,'p1',6,0,true);(e as any).turnPhase='ACTIONS_ALLOWED';
  MonopolyAI.executeStep(e);assert.equal(e.getTileRuntime(6).isMortgaged,false);
  const before=e.getPlayer('p1')!.cash;MonopolyAI.executeStep(e);
  assert.equal(e.getPlayer('p1')!.cash,before);
  assert.equal(e.getTileRuntime(6).isMortgaged,false);
}
// Manual play, computer players and human takeover earn the same single-tile
// landing reward, even with ample cash and an entire colour group at level 4.
for (const team of [false, true]) {
  for (const control of ['manual', 'computer', 'takeover'] as const) {
    for (const level of [0, 4]) {
      let dice: number[] = [];
      const e = new MonopolyEngine(Array.from({ length: 4 }, (_, i) => ({
        id: `p${i + 1}`, name: `P${i + 1}`, isAI: control === 'computer',
      })), { gameMode: team ? 'TEAM_2V2' : 'FREE_FOR_ALL', allowTrading: false },
      () => dice.shift() ?? .42);
      e.start();
      const actor = e.getCurrentPlayer();
      const owner = team ? 'p3' : actor.id;
      for (const id of [6, 8, 9]) own(e, owner, id, level);
      actor.cash = 20_000_000;
      actor.position = 3;
      const before = e.getSnapshot();
      const initialSeq = e.getEventHistory().at(-1)!.seq;
      const automated = control === 'takeover' ? new Set([actor.id]) : undefined;
      dice = [0, .2]; // 1 + 2: land on 6, without a doubles bonus roll.
      if (control === 'manual') e.rollDice();
      else assert.equal(MonopolyAI.executeStep(e, automated), true);
      assert.equal(actor.position, 6);
      assert.deepEqual([6, 8, 9].map(id => e.getTileRuntime(id).houses), [level + 1, level, level]);
      if (control === 'manual') e.endTurn();
      else assert.equal(MonopolyAI.executeStep(e, automated), true);
      assert.equal(e.getCurrentPlayer().id, 'p2', `${control} must finish without buying extra buildings`);
      assert.deepEqual(e.getAllTileRuntimes().filter(t => t.houses !== before.tiles[t.id].houses).map(t => t.id), [6]);
      assert.deepEqual(e.getAllPlayers().map(p => p.cash), before.players.map(p => p.cash));
      assert.equal(actor.isAI, control === 'computer', 'Takeover preserves the human player type');
      const built = e.getEventHistory().filter(ev => ev.seq! > initialSeq! && ev.type === 'HOUSE_BUILT');
      assert.equal(built.length, 1);
      assert.equal(built[0].data!.tileId, 6);
      assert.equal(built[0].data!.ownerId, owner);
      assert.equal(built[0].data!.reason, 'AUTO_ON_LAND');
      assert.equal(built[0].data!.cost, 0);
    }
  }
}
// Takeover uses exactly the same policy without changing the human's original type.
{
  const e=make();e.getPlayer('p1')!.isAI=false;own(e,'p1',6,0,true);(e as any).turnPhase='ACTIONS_ALLOWED';
  assert.equal(MonopolyAI.executeStep(e),false);
  assert.equal(MonopolyAI.executeStep(e,new Set(['p1'])),true);
  assert.equal(e.getTileRuntime(6).isMortgaged,false);assert.equal(e.getPlayer('p1')!.isAI,false);
}
// Independent engines do not inherit another game's proactive-trade memory.
{
  const e=make();own(e,'p1',1);own(e,'p2',6);(e as any).turnPhase='ACTIONS_ALLOWED';
  e.proposeTrade({receiverId:'p2',offeredPropertyIds:[1],offeredCash:150_000,requestedPropertyIds:[6],requestedCash:0});
  for(let i=0;i<8&&e.getActiveTrade();i++)MonopolyAI.executeStep(e);
  assert.equal(e.getActiveTrade(),null,'AI counter-offers have a finite budget');
}
{
  const e=make();own(e,'p1',1);e.getPlayer('p2')!.isAI=false;(e as any).turnPhase='ACTIONS_ALLOWED';
  e.proposeTrade({receiverId:'p2',offeredPropertyIds:[1],offeredCash:0,requestedPropertyIds:[],requestedCash:300_000});
  assert.equal(MonopolyAI.executeStep(e),false,'Wait for human trade recipient');
  assert.ok(e.getActiveTrade());
}
for(let repeat=0;repeat<2;repeat++){
  const e=make();own(e,'p1',1);own(e,'p2',3);(e as any).turnPhase='ACTIONS_ALLOWED';
  MonopolyAI.executeStep(e);assert.equal(e.getActiveTrade()?.receiverId,'p2');
}
// Description, amount and execution stay aligned; a hotel costs four houses to maintain.
for(const cards of [CHANCE_CARDS,COMMUNITY_CHEST_CARDS]){
  assert.equal(cards.length,16);assert.equal(new Set(cards.map(c=>c.id)).size,16);
  for(const card of cards){
    for(const value of [card.amount,card.houseAmount,card.hotelAmount])if(value!==undefined)assert.ok(card.description.replaceAll(',','').includes(String(value)),card.id);
    if(card.action==='PROPERTY_REPAIRS')assert.equal(card.hotelAmount,4*card.houseAmount!);
  }
}
for(const id of ['chance_pay_players','chest_opera_night','chest_birthday']){
  const e=make(),card=[...CHANCE_CARDS,...COMMUNITY_CHEST_CARDS].find(c=>c.id===id)!;
  const before=e.getAllPlayers().reduce((sum,p)=>sum+p.cash,0);
  (e as any).executeCardAction(e.getCurrentPlayer(),card,7);
  assert.equal(e.getAllPlayers().reduce((sum,p)=>sum+p.cash,0),before,'Player transfers conserve cash');
}
{
  const e=make();own(e,'p1',1,4);own(e,'p1',3,5);
  const card=CHANCE_CARDS.find(c=>c.action==='PROPERTY_REPAIRS')!;
  const cash=e.getCurrentPlayer().cash;(e as any).executeCardAction(e.getCurrentPlayer(),card,7);
  assert.equal(e.getCurrentPlayer().cash,cash-4*card.houseAmount!-card.hotelAmount!);
  assert.equal(getTile(1).price,600_000,'Base property economy is unchanged');
}
console.log('✅ Shared AI: reserve/set/block/team auction/liquidation/redemption/landing-only build parity/takeover; balanced cards and transfer conservation');
