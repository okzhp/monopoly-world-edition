import assert from 'node:assert/strict';
import {MonopolyEngine,CHANCE_CARDS} from '@monopoly/core';
import {DICE_ROLL_DURATION_MS, formatEventLogMessage, presentationDuration, RENT_TRANSFER_DURATION_MS} from '@monopoly/protocol';
import {EventPresentationQueue,type PresentationFrame} from '../src/animations/EventPresentationQueue.js';
import {formatPopupEvent,getPopupDuration} from '../src/utils/actionLog.js';
for(const [length,duration] of [[0,700],[10,700],[11,1200],[15,1200],[16,1500],[20,1500],[21,2000]]){
 assert.equal(getPopupDuration(`【${'字'.repeat(length)}】 🪙 $12345.67`),duration,`${length}-character boundary`);
}
assert.equal(getPopupDuration('P1 买下巴黎火车站 $200'),700);
assert.equal(getPopupDuration('【漫步星空的旅人】买下巴黎火车站 $200'),1200);
assert.equal(getPopupDuration('【甲】支付 $25 给【刚烤好的奶油面包】'),1200);
const e=new MonopolyEngine([{id:'p1',name:'P1'},{id:'p2',name:'P2'}]);e.start();e.getPlayer('p1')!.position=2;
const shown:PresentationFrame[]=[];let paused=false, idleCalls=0;
const q=new EventPresentationQueue(e.getSnapshot(),{frame:f=>shown.push(f),busy:()=>{},idle:()=>{idleCalls++;},paused:()=>paused});
try{
 const back=CHANCE_CARDS.find(c=>c.action==='GO_BACK_SPACES')!;
 (e.cardDeck as any).chanceDrawPile=[back,...CHANCE_CARDS.filter(c=>c!==back)];
 const packet: Array<Pick<PresentationFrame, 'event' | 'snapshot'>> = [];
 e.on(event => packet.push({event, snapshot:e.getSnapshot()}));e.diceRoller.enqueueRoll(2,3);e.rollDice();
 q.enqueueBatch(packet);
 assert.equal(idleCalls,0,'An instantaneous roll event cannot publish the packet’s final position ahead of its move');
 assert.deepEqual(shown.at(-1)!.movement,{id:shown.at(-1)!.event.seq,playerId:'p1',from:2,to:7,steps:5});
 assert.equal(shown.at(-1)!.notice,'【P1】前进到机会');
 assert.equal(presentationDuration(shown.at(-1)!.event, shown.at(-1)!.snapshot.players), 750);
 assert.equal(shown.some(f=>f.event.type==='CARD_DRAWN'),false,'Card waits for the first movement');
 q.completeMovement(shown.at(-1)!.movement!.id);
 assert.equal(shown.at(-1)!.notice,'【P1】前进到机会','The notice can finish reading after a short move');
 q.advance(shown.at(-1)!.durationMs!);
 assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');assert.equal(shown.at(-1)!.snapshot.players[0].position,7);
 paused=true;q.advance(4000);assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');
 paused=false;q.advance(shown.at(-1)!.durationMs!-1);assert.equal(shown.at(-1)!.event.type,'CARD_DRAWN');q.advance(1);
 assert.equal(shown.at(-1)!.movement!.steps,-4);assert.equal(shown.at(-1)!.movement!.from,7);assert.equal(shown.at(-1)!.movement!.to,3);
 q.completeMovement(shown.at(-1)!.movement!.id);
 assert.equal(shown.at(-1)!.notice,'【P1】后退到夏威夷');
 q.advance(2000);assert.equal(q.busy,false);
 const count=shown.length;q.completeMovement(999);assert.equal(shown.length,count);
}finally{q.dispose();}

const autoGame = new MonopolyEngine([{id:'p1',name:'P1',isAI:true},{id:'p2',name:'P2',isAI:true}]);
autoGame.start();
const autoFrames: Array<Pick<PresentationFrame, 'event' | 'snapshot'>> = [];
autoGame.on(event => { if (event.type === 'DICE_ROLLED' || event.type === 'PLAYER_MOVE') autoFrames.push({event, snapshot:autoGame.getSnapshot()}); });
autoGame.diceRoller.enqueueRoll(1,2); autoGame.rollDice();
const rendered: PresentationFrame[] = [];
const oldPositions = { ...autoFrames[0].snapshot, players: autoFrames[0].snapshot.players.map(p => p.id==='p1' ? { ...p, position: 10 } : p) };
const autoQueue = new EventPresentationQueue(oldPositions, { frame:f=>rendered.push(f), busy:()=>{}, idle:()=>{}, paused:()=>false, animateRolls:true });
try {
  autoQueue.enqueueBatch(autoFrames);
  assert.equal(rendered.at(-1)!.rolling, true);
  assert.equal(rendered.at(-1)!.snapshot.players[0].position, 0, 'The roll uses the latest starting position from its own snapshot');
  autoQueue.advance(DICE_ROLL_DURATION_MS - 1);
  assert.equal(rendered.at(-1)!.rolling, true);
  autoQueue.advance(1);
  const firstMove = rendered.at(-1)!;
  assert.ok(firstMove.movement);
  assert.equal(firstMove.notice, '【P1】前进到夏威夷');
  const nextRoll = { ...autoFrames[0].event, playerId:'p2', seq:firstMove.event.seq + 1 };
  autoQueue.enqueueBatch([{event:nextRoll,snapshot:firstMove.snapshot}]);
  autoQueue.advance(5000);
  assert.equal(rendered.at(-1), firstMove, 'A new AI roll packet cannot skip an unfinished move, even if its estimated duration elapsed');
  autoQueue.completeMovement(firstMove.movement.id);
  assert.equal(rendered.at(-1)?.event.playerId, 'p2');
  assert.equal(rendered.at(-1)?.rolling, true);
} finally { autoQueue.dispose(); }

// Dice numbers stay in the detailed log, including doubles.
const doubles=new MonopolyEngine([{id:'p1',name:'P1'},{id:'p2',name:'P2'}]);doubles.start();
const frames:PresentationFrame[]=[];
const dq=new EventPresentationQueue(doubles.getSnapshot(),{frame:f=>frames.push(f),busy:()=>{},idle:()=>{},paused:()=>false});
try{
 doubles.on(ev=>dq.enqueue(ev,doubles.getSnapshot()));doubles.diceRoller.enqueueRoll(1,1);doubles.rollDice();
 const roll=frames.find(frame=>frame.event.type==='DICE_ROLLED')!;
 assert.equal(roll.notice,'');
 assert.equal(formatEventLogMessage(roll.event,roll.snapshot.players),'【P1】摇骰子[1,1]');
 assert.equal(frames.at(-1)!.movement!.steps,2);
 dq.dispose();const count=frames.length;dq.completeMovement(frames.at(-1)!.movement!.id);dq.advance(10000);
 assert.equal(frames.length,count,'New-game disposal cancels pending card notices');
}finally{dq.dispose();}

for (const deferred of [false, true]) {
 const game = new MonopolyEngine([{id:'p1',name:'甲'},{id:'p2',name:'乙'}]);
 game.start();
 const payer = game.getPlayer('p1')!, recipient = game.getPlayer('p2')!;
 payer.properties.push(6);
 game.getTileRuntime(6).ownerId = payer.id;
 recipient.properties.push(3);
 game.getTileRuntime(3).ownerId = recipient.id;
 if (deferred) payer.cash = 0;
 const originalCash = recipient.cash;
 const queueFrames: PresentationFrame[] = [];
 const queue = new EventPresentationQueue(game.getSnapshot(), {
   frame: frame => queueFrames.push(frame), busy: () => {}, idle: () => {}, paused: () => false,
 });
 try {
   game.on(event => queue.enqueue(event, game.getSnapshot()));
   game.diceRoller.enqueueRoll(1, 2);
   game.rollDice();
   assert.equal(queueFrames.at(-1)!.notice, '【甲】前进到夏威夷');
   queue.completeMovement(queueFrames.at(-1)!.movement!.id);
   queue.advance(queueFrames.at(-1)!.durationMs!);
   const rent = queueFrames.find(frame => frame.event.type === 'RENT_PAID')!;
   if (deferred) {
     assert.equal(rent.rentTransfer, undefined, 'Unpaid rent does not animate');
     assert.equal(rent.notice, '');
     assert.equal(game.mortgageProperty(6).success, true);
     assert.equal(game.resolveDebt().success, true);
     assert.equal(queueFrames.at(-1)!.event.type, 'DEBT_RESOLVED');
   }
   const payment = queueFrames.at(-1)!;
   assert.deepEqual(payment.rentTransfer, { payerId: 'p1', recipientId: 'p2' });
   assert.equal(payment.notice, '【甲】在夏威夷交租12给【乙】');
   const fractionalPayment = { ...payment.event, type: 'RENT_PAID' as const,
     data: { payerId: 'p1', ownerId: 'p2', tileId: 3, paid: true, rent: 65_000 } };
   assert.equal(formatPopupEvent(fractionalPayment, payment.snapshot.players), '【甲】在夏威夷交租7给【乙】');
   assert.equal(payment.durationMs, Math.max(getPopupDuration(payment.notice), RENT_TRANSFER_DURATION_MS));
   assert.equal(presentationDuration(payment.event, payment.snapshot.players), payment.durationMs);
   assert.ok(payment.snapshot.players.find(p => p.id === recipient.id)!.cash > originalCash);
 } finally { queue.dispose(); }
}
const moved = autoFrames.find(frame => frame.event.type === 'PLAYER_MOVE')!;
const salaryMove = { ...moved.event, data: { ...moved.event.data, salary: 2_000_000 } };
assert.equal(formatPopupEvent(salaryMove, moved.snapshot.players), '【P1】前进到夏威夷，经过起点领取薪资200');
const card = CHANCE_CARDS.find(card => card.id === 'CHANCE_pay_players_4');
assert.equal(formatPopupEvent({ ...moved.event, type: 'CARD_DRAWN', data: { card } }, moved.snapshot.players), '【P1】获得机会，付给每人100');
console.log('✅ Event playback: movement notices, card, rent, dice log, pause and disposal');
