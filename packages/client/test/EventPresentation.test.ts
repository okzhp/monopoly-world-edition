import assert from 'node:assert/strict';
import {MonopolyEngine,CHANCE_CARDS} from '@monopoly/core';
import {EventPresentationQueue,type PresentationFrame} from '../src/animations/EventPresentationQueue.js';
import {formatPopupEvent,getPopupDuration} from '../src/utils/actionLog.js';
for(const [length,duration] of [[0,700],[10,700],[11,1200],[15,1200],[16,1500],[20,1500],[21,2000]]){
 assert.equal(getPopupDuration(`P1（人类） ${'字'.repeat(length)} $12345.67`),duration,`${length}-character boundary`);
}
assert.equal(getPopupDuration('P1 买下巴黎火车站 $200'),700);
assert.equal(getPopupDuration('P1抽到银行分红：银行向你支付投资分红 $50'),1500);
const e=new MonopolyEngine([{id:'p1',name:'P1'},{id:'p2',name:'P2'}]);e.start();e.getPlayer('p1')!.position=2;
const shown:PresentationFrame[]=[];let paused=false;
const q=new EventPresentationQueue(e.getSnapshot(),{frame:f=>shown.push(f),busy:()=>{},idle:()=>{},paused:()=>paused});
try{
 const back=CHANCE_CARDS.find(c=>c.action==='GO_BACK_SPACES')!;
 (e.cardDeck as any).chanceDrawPile=[back,...CHANCE_CARDS.filter(c=>c!==back)];
 e.on(ev=>q.enqueue(ev,e.getSnapshot()));e.diceRoller.enqueueRoll(2,3);e.rollDice();
 assert.deepEqual(shown.at(-1)!.movement,{id:shown.at(-1)!.event.seq,playerId:'p1',from:2,to:7,steps:5});
 assert.equal(shown.some(f=>f.event.type==='CARD_DRAWN'),false,'Card waits for the first movement');
 q.completeMovement(shown.at(-1)!.movement!.id);
 assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');assert.equal(shown.at(-1)!.snapshot.players[0].position,7);
 paused=true;q.advance(4000);assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');
 paused=false;q.advance(shown.at(-1)!.durationMs!-1);assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');q.advance(1);
 assert.equal(shown.at(-1)!.movement!.steps,-3);assert.equal(shown.at(-1)!.movement!.from,7);assert.equal(shown.at(-1)!.movement!.to,4);
 q.completeMovement(shown.at(-1)!.movement!.id);q.advance(2000);assert.equal(q.busy,false);
 const count=shown.length;q.completeMovement(999);assert.equal(shown.length,count);
}finally{q.dispose();}

// Doubles receive one readable notice before movement; normal rolls remain instant.
const doubles=new MonopolyEngine([{id:'p1',name:'P1'},{id:'p2',name:'P2'}]);doubles.start();
const frames:PresentationFrame[]=[];
const dq=new EventPresentationQueue(doubles.getSnapshot(),{frame:f=>frames.push(f),busy:()=>{},idle:()=>{},paused:()=>false});
try{
 doubles.on(ev=>dq.enqueue(ev,doubles.getSnapshot()));doubles.diceRoller.enqueueRoll(1,1);doubles.rollDice();
 const notice=frames.at(-1)!;
 assert.equal(notice.event.type,'DICE_ROLLED');assert.equal(notice.notice,true);
 assert.match(formatPopupEvent(notice.event,notice.snapshot.players),/掷出双数/);
 dq.advance(notice.durationMs!-1);assert.equal(frames.at(-1),notice);
 dq.advance(1);assert.equal(frames.at(-1)!.movement!.steps,2);
 dq.dispose();const count=frames.length;dq.completeMovement(frames.at(-1)!.movement!.id);dq.advance(10000);
 assert.equal(frames.length,count,'New-game disposal cancels pending card notices');
}finally{dq.dispose();}
console.log('✅ Event playback: forward → length-based card notice → backward, doubles, pause, disposal and single completion');
