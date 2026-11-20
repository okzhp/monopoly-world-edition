import assert from 'node:assert/strict';
import { MonopolyEngine } from '../dist/index.js';

const players = Array.from({ length: 4 }, (_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }));
const create = (config: Record<string, unknown> = {}) => {
  const engine = new MonopolyEngine(players, { gameMode: 'TEAM_2V2', ...config });
  engine.start();
  return engine;
};
const give = (engine: MonopolyEngine, playerId: string, tileId: number) => {
  engine.getTileRuntime(tileId).ownerId = playerId;
  engine.getPlayer(playerId)!.properties.push(tileId);
};
const land = (engine: MonopolyEngine, playerId: string, tileId: number) => {
  const player = engine.getPlayer(playerId)!;
  player.position = tileId;
  (engine as any).resolveTileLanding(player, tileId, 7);
};

assert.throws(() => new MonopolyEngine([...players, { id: 'p5', name: '五' }]), /between 2 and 4/);
assert.throws(() => new MonopolyEngine(players.slice(0, 2), { gameMode: 'TEAM_2V2' }), /4 名玩家/);
assert.throws(() => new MonopolyEngine(players.map((p) => ({ ...p, teamId: 'A' })), { gameMode: 'TEAM_2V2' }), /每队 2 人/);
assert.deepEqual(create().getAllPlayers().map((p) => p.teamId), ['A', 'B', 'A', 'B']);

// A teammate keeps ownership and both cash balances, and receives the free building.
{
  const engine = create();
  give(engine, 'p3', 1);
  const actor = engine.getPlayer('p1')!;
  const owner = engine.getPlayer('p3')!;
  const cash = [actor.cash, owner.cash];
  land(engine, 'p1', 1);
  assert.equal(engine.getTileRuntime(1).houses, 1);
  assert.equal(engine.getTileRuntime(1).ownerId, 'p3');
  assert.deepEqual([actor.cash, owner.cash], cash);
  const event = engine.getEventHistory().find((event) => event.type === 'HOUSE_BUILT')!;
  assert.match(event.message, /玩家1.*队友.*玩家3.*免费自动加盖/);
  assert.equal(event.data!.ownerId, 'p3');
  assert.equal(event.data!.teammateLanding, true);
  assert.equal(event.playerId, 'p1');
  engine.getTileRuntime(1).isMortgaged = true;
  land(engine, 'p1', 1);
  assert.equal(engine.getTileRuntime(1).houses, 1, 'Mortgaged teammate property cannot upgrade');
}

// Opponents still pay rent; teammates never pay at train stations/utilities either.
{
  const engine = create();
  give(engine, 'p2', 1);
  const cash = engine.getPlayer('p1')!.cash;
  land(engine, 'p1', 1);
  assert.ok(engine.getPlayer('p1')!.cash < cash);
  assert.equal(engine.getTileRuntime(1).houses, 0);
  for (const id of [5, 12]) {
    give(engine, 'p3', id);
    const before = engine.getPlayer('p1')!.cash;
    land(engine, 'p1', id);
    assert.equal(engine.getPlayer('p1')!.cash, before);
  }
}

// No implicit alliance in free-for-all, even when callers supply matching team tags.
{
  const engine = new MonopolyEngine(players.map((p) => ({ ...p, teamId: 'A' })));
  engine.start();
  give(engine, 'p3', 1);
  const before = engine.getPlayer('p1')!.cash;
  land(engine, 'p1', 1);
  assert.ok(engine.getPlayer('p1')!.cash < before);
  assert.equal(engine.getTileRuntime(1).houses, 0);
}

// Team assets, rather than the richest single player, determine target and round wins.
for (const victoryCondition of ['TARGET_CASH', 'MAX_TURNS'] as const) {
  const engine = create({ victoryCondition, targetCashGoal: 35_000_000, maxTurnLimit: 1 });
  engine.getPlayer('p1')!.cash = 18_000_000;
  engine.getPlayer('p3')!.cash = 18_000_000;
  engine.getPlayer('p2')!.cash = 25_000_000;
  engine.getPlayer('p4')!.cash = 1_000_000;
  if (victoryCondition === 'MAX_TURNS') (engine as any).currentRound = 2;
  assert.equal((engine as any).checkGameOverConditions(), true);
  assert.equal(engine.getSnapshot().winnerTeamId, 'A');
}

// One bankrupt teammate does not eliminate the team, and the other can still win.
{
  const engine = create();
  engine.getPlayer('p3')!.isBankrupt = true;
  assert.equal((engine as any).checkGameOverConditions(), false);
  engine.getPlayer('p2')!.isBankrupt = true;
  engine.getPlayer('p4')!.isBankrupt = true;
  assert.equal((engine as any).checkGameOverConditions(), true);
  assert.equal(engine.getSnapshot().winnerTeamId, 'A');
}

console.log('✅ Team mode: 4-player cap, team validation, friendly upgrades/logs, rent, solo isolation, team victory');
