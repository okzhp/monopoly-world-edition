import assert from 'node:assert/strict';
import { MonopolyEngine, getTile } from '../dist/index.js';

const create = (team = false, count = 4) => {
  const engine = new MonopolyEngine(Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` })), {
    gameMode: team ? 'TEAM_2V2' : 'FREE_FOR_ALL', mandatoryAuction: false,
  });
  engine.start();
  return engine;
};
const give = (engine: MonopolyEngine, id: number, playerId = 'p1', houses = 0, mortgaged = false) => {
  engine.getPlayer(playerId)!.properties.push(id);
  Object.assign(engine.getTileRuntime(id), { ownerId: playerId, houses, isMortgaged: mortgaged, ...(mortgaged ? { mortgagePrincipal: 300_000 } : {}) });
};
const released = (engine: MonopolyEngine, id: number) => {
  assert.equal(engine.getTileRuntime(id).ownerId, null);
  assert.equal(engine.getTileRuntime(id).houses, 0);
  assert.equal(engine.getTileRuntime(id).isMortgaged, false);
  assert.equal(engine.getTileRuntime(id).mortgagePrincipal, undefined);
  assert.equal(engine.calculateRent(id).finalRent, 0);
};

// Complete color groups double every tier, while mortgage and split ownership retain their rules.
{
  const engine = create();
  give(engine, 1); give(engine, 3);
  for (let level = 0; level <= 5; level++) {
    engine.getTileRuntime(1).houses = level;
    assert.equal(engine.calculateRent(1).finalRent, getTile(1).rentTiers![level] * 2);
    engine.getTileRuntime(3).isMortgaged = true;
    assert.equal(engine.calculateRent(1).finalRent, getTile(1).rentTiers![level]);
    assert.equal(engine.calculateRent(3).finalRent, 0);
    engine.getTileRuntime(3).isMortgaged = false;
  }
  engine.getTileRuntime(3).ownerId = 'p2';
  assert.equal(engine.calculateRent(1).finalRent, getTile(1).rentTiers![5]);
}

// Bankruptcy releases all asset categories to public ownership regardless of creditor.
for (const creditor of ['BANK', 'PLAYERS', 'p2']) {
  const engine = create();
  give(engine, 1, 'p1', 3); give(engine, 3, 'p1', 5, true); give(engine, 5); give(engine, 12);
  const debtor = engine.getPlayer('p1')!;
  (engine as any).chargePlayerMoney(debtor, 1_000_000_000, creditor, 'RENT');
  assert.equal(debtor.isBankrupt, true);
  assert.deepEqual(debtor.properties, []);
  for (const id of [1, 3, 5, 12]) released(engine, id);
  assert.deepEqual(engine.getPlayer('p2')!.properties, []);
  assert.equal(engine.getCurrentPlayer().id, 'p2');
  // Another player can buy the released land at its original price.
  const buyer = engine.getCurrentPlayer(); buyer.position = 1;
  (engine as any).resolveTileLanding(buyer, 1, 7);
  assert.equal(engine.buyProperty(), true);
  assert.equal(engine.getTileRuntime(1).ownerId, buyer.id);
}

for (const phase of ['TURN_START', 'ACTIONS_ALLOWED', 'AWAITING_BUY_DECISION']) {
  const engine = create(); give(engine, 1, 'p1', 5, true);
  (engine as any).turnPhase = phase;
  assert.equal(engine.surrender('p2').success, false, 'Other seats cannot surrender during this turn');
  assert.equal(engine.surrender('p1').success, true);
  released(engine, 1);
  assert.equal(engine.getPlayer('p1')!.cash, 0);
  assert.equal(engine.getCurrentPlayer().id, 'p2');
  assert.equal(engine.surrender('p1').success, false);
  const events = engine.getEventHistory().filter(e => e.type === 'BANKRUPT');
  assert.equal(events.length, 1); assert.equal(events[0].data?.surrendered, true);
}

// A passive debtor can surrender without skipping the current turn or the next debtor.
{
  const engine = create(); give(engine, 1, 'p2'); give(engine, 3, 'p3');
  engine.getPlayer('p2')!.cash = 0; engine.getPlayer('p3')!.cash = 0;
  (engine as any).chargePlayerMoney(engine.getPlayer('p2'), 100_000, 'p1', 'CARD');
  (engine as any).chargePlayerMoney(engine.getPlayer('p3'), 100_000, 'p1', 'CARD');
  assert.equal(engine.surrender('p1').success, false);
  assert.equal(engine.surrender('p2').success, true); released(engine, 1);
  assert.equal(engine.getDebtState()?.debtorId, 'p3');
  assert.equal(engine.getCurrentPlayer().id, 'p1');
  assert.equal(engine.mortgageProperty(3).success, true);
  assert.equal(engine.resolveDebt().success, true);
  assert.equal(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
}

{
  const engine = create(true); give(engine, 1);
  assert.equal(engine.surrender().success, true);
  assert.equal(engine.isGameOver(), false, 'A surrendered teammate does not eliminate the team');
  assert.equal(engine.getPlayer('p3')!.isBankrupt, false);
}
{
  const engine = create(false, 2);
  assert.equal(engine.surrender().success, true);
  assert.equal(engine.isGameOver(), true);
  assert.equal(engine.getWinner()?.id, 'p2');
}
{
  const engine = create(); engine.startAuction(1);
  assert.equal(engine.surrender().success, false, 'Finish a nested auction before surrendering');
}
console.log('✅ Updated rules: rent tiers, public bankruptcy assets, repurchase, surrender seats/debt queue/team/victory');
