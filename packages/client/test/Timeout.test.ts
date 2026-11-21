import assert from 'node:assert/strict';
import { MonopolyEngine } from '@monopoly/core';
import { ThinkingClock, getDecisionContext, executeTimeout } from '../src/utils/turnTimeout.js';
import { formatPopupEvent, formatEventLogMessage } from '../src/utils/actionLog.js';

const createGame = (ai = false) => {
  let randomIndex = 0;
  const engine = new MonopolyEngine([{ id: 'p1', name: '玩家1', isAI: ai }, { id: 'p2', name: '玩家2', isAI: ai }],
    { mandatoryAuction: false, allowTrading: true }, () => randomIndex++ % 2 ? .7 : .01);
  engine.start();
  return engine;
};
const engine = createGame();
const turn = getDecisionContext(engine)!;
const clock = new ThinkingClock();
assert.equal(clock.sample(turn, 15, 0, false), 15000);
assert.equal(clock.sample(turn, 15, 4000, false), 11000);
assert.equal(clock.sample(turn, 15, 5000, true), 10000);
assert.equal(clock.sample(turn, 15, 12000, false), 10000, 'Animation time does not consume thinking time');
engine.getCurrentPlayer().properties.push(1);
engine.getTileRuntime(1).ownerId = 'p1';
engine.mortgageProperty(1);
assert.equal(getDecisionContext(engine)!.key, turn.key);
assert.equal(clock.sample(getDecisionContext(engine), 15, 13000, false), 9000, 'Elapsed time advances until a successful action explicitly resets the clock');
clock.reset(getDecisionContext(engine)!, 15);
assert.equal(clock.sample(getDecisionContext(engine), 15, 13000, false), 15000, 'Successful action explicitly resets the active deadline');
assert.equal(new ThinkingClock().sample(turn, 0, 0, false), null);

engine.startAuction(3);
engine.bidAuction(60000);
const auction = getDecisionContext(engine)!;
assert.equal(auction.actorId, 'p2');
assert.equal(auction.kind, 'AUCTION');
assert.equal(clock.sample(auction, 15, 14000, false), 15000);
executeTimeout(engine);
assert.equal(engine.getAuctionState(), null);
assert.equal(clock.sample(getDecisionContext(engine), 15, 16000, false), 14000, 'Parent budget resumes after nested decision');
executeTimeout(engine);
assert.equal(engine.getCurrentPlayer().id, 'p2');
assert.equal(clock.sample(getDecisionContext(engine), 15, 17000, false), 15000);

for (const ai of [false, true]) {
  const game = createGame(ai);
  let rolls = 0;
  executeTimeout(game, () => { rolls++; game.rollDice(); });
  assert.equal(rolls, 1);
  assert.equal(game.getTurnPhase(), 'AWAITING_BUY_DECISION');
  executeTimeout(game);
  assert.equal(game.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert.equal(game.getCurrentPlayer().properties.length, 0, 'Timeout passes a purchase rather than spending cash');
  executeTimeout(game);
  assert.equal(game.getCurrentPlayer().id, 'p2');
}

const trading = createGame();
(trading as any).turnPhase = 'ACTIONS_ALLOWED';
trading.proposeTrade({ receiverId: 'p2', offeredCash: 10000, requestedCash: 0, offeredPropertyIds: [], requestedPropertyIds: [] });
assert.equal(getDecisionContext(trading)!.actorId, 'p2');
executeTimeout(trading);
assert.equal(trading.getActiveTrade(), null);
assert.equal(trading.getEventHistory().at(-1)!.type, 'TRADE_REJECTED');

const debt = createGame();
const debtor = debt.getPlayer('p2')!;
debtor.cash = 0;
debtor.properties.push(1);
debt.getTileRuntime(1).ownerId = debtor.id;
(debt as any).chargePlayerMoney(debtor, 250000, 'p1', 'CARD');
assert.equal(getDecisionContext(debt)!.actorId, 'p2');
executeTimeout(debt);
assert.equal(debt.getDebtState(), null);
assert.equal(debtor.isBankrupt, false);
assert.equal(debt.getTileRuntime(1).isMortgaged, true);
assert.equal(debt.getPlayer('p1')!.cash, 8250000);
const insolvent = createGame();
insolvent.getPlayer('p2')!.cash = 0;
(insolvent as any).chargePlayerMoney(insolvent.getPlayer('p2'), 500000, 'p1', 'CARD');
executeTimeout(insolvent);
assert.equal(insolvent.getPlayer('p2')!.isBankrupt, true);

const popup = formatPopupEvent({ seq: 1, timestamp: 0, type: 'HOUSE_BUILT', message: '',
  data: { playerId: 'p1', ownerId: 'p2', teammateLanding: true, tileId: 1, cost: 0, houses: 1 } }, engine.getAllPlayers());
assert.match(popup, /P1 为队友 P2.*建筑\+1/);
assert.ok(popup.length < 40);
assert.equal(formatPopupEvent({ seq: 2, timestamp: 0, type: 'PROPERTY_PASSED',
  message: '', playerId: 'p1', data: { tileId: 32 } }, engine.getAllPlayers()), 'P1放弃购买香港');
console.log('✅ Global thinking clock: budgets, pause/resume, human/AI, auction, trade, debt recovery and bankruptcy');

// An ordinary timeout cannot spend or mortgage assets. Mandatory rescue stops
// as soon as enough cash exists, leaving remaining assets untouched.
{
  const game = createGame();
  game.getCurrentPlayer().properties.push(1, 3);
  for (const id of [1, 3]) game.getTileRuntime(id).ownerId = 'p1';
  (game as any).turnPhase = 'ACTIONS_ALLOWED';
  executeTimeout(game);
  assert.ok(!game.getTileRuntime(1).isMortgaged && !game.getTileRuntime(3).isMortgaged);
  const debtor = game.getPlayer('p1')!;
  debtor.cash = 0;
  (game as any).chargePlayerMoney(debtor, 250000, 'p2', 'RENT');
  executeTimeout(game);
  assert.equal(game.getDebtState(), null);
  assert.equal(game.getTileRuntime(1).isMortgaged, true);
  assert.equal(game.getTileRuntime(3).isMortgaged, false);
}
assert.equal(formatEventLogMessage({ seq: 1, timestamp: 0, type: 'HOUSE_SOLD',
  message: '玩家1 回收资金 5000，现有现金 5000。现存房屋：0。',
  data: { refund: 5000, cash: 5000, remainingHouses: 0 } }),
  '玩家1 回收资金 $0.5，现有现金 $0.5。现存房屋：0。');
assert.equal(formatEventLogMessage({ seq: 2, timestamp: 0, type: 'RENT_PAID',
  message: '支付租金 $1,000,000', data: { rent: 1000000 } }), '支付租金 $100');
assert.equal(formatEventLogMessage({ seq: 3, timestamp: 0, type: 'TURN_START',
  message: '轮到玩家【玩家 1 (人类)】行动，对手【电脑 2 (AI)】' }),
  '轮到P1（人类）行动，对手P2（AI）');
const renamed = createGame();
renamed.getPlayer('p1')!.name = '任意昵称';
renamed.getPlayer('p2')!.isAI = true;
assert.equal(formatEventLogMessage({ seq: 4, timestamp: 0, type: 'RENT_PAID',
  message: '【任意昵称】向【玩家2】支付租金 5000', data: { rent: 5000 } }, renamed.getAllPlayers()),
  'P1（人类）向P2（AI）支付租金 $0.5');
