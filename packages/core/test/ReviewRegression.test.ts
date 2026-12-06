import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { MonopolyEngine, BOARD_TILES, getTile, CardDeckManager, CHANCE_CARDS, COMMUNITY_CHEST_CARDS, DiceRoller } from '../dist/index.js';

const create = () => {
  const engine = new MonopolyEngine([{ id: 'p1', name: '一' }, { id: 'p2', name: '二' }]);
  engine.start();
  return engine;
};

assert.deepEqual([5, 15, 25, 35].map((id) => getTile(id).name), [
  '纽约火车站', '巴黎火车站', '东京火车站', '北京火车站',
]);
assert.equal(getTile(12).name, '电力公司');
assert.equal(getTile(28).name, '自来水公司');

// A same-turn build/sell loop must never create money.
{
  const engine = create();
  const player = engine.getCurrentPlayer();
  player.properties.push(1, 3);
  for (const id of player.properties) engine.getTileRuntime(id).ownerId = player.id;
  const initialCash = player.cash;
  for (let cycle = 0; cycle < 3; cycle++) {
    assert.equal(engine.buildHouse(1).success, true);
    assert.equal(engine.sellHouse(1).success, true);
  }
  assert.equal(player.cash, initialCash - 3 * getTile(1).houseCost! / 2);
  player.cash = 0;
  assert.equal(engine.buildHouse(1).success, false);
}

// Automatic landing rewards remain free and need no complete color group,
// with no global inventory limits and a per-tile maximum of five levels.
for (const hotel of [false, true]) {
  const engine = create();
  const player = engine.getCurrentPlayer();
  player.properties.push(1);
  engine.getTileRuntime(1).ownerId = player.id;
  engine.getTileRuntime(1).houses = hotel ? 4 : 0;
  const others = BOARD_TILES.filter((tile) => tile.type === 'PROPERTY' && tile.id !== 1);
  for (const tile of others.slice(0, hotel ? 12 : 8)) engine.getTileRuntime(tile.id).houses = hotel ? 5 : 4;
  const land = () => (engine as any).resolveTileLanding(player, 1, 7);
  const cash = player.cash;
  land();
  assert.equal(engine.getTileRuntime(1).houses, hotel ? 5 : 1);
  land();
  assert.equal(engine.getTileRuntime(1).houses, hotel ? 5 : 2);
  assert.equal(player.cash, cash);
}

// Hotels can always be downgraded regardless of the global house count.
for (const usedHouses of [28, 29, 32]) {
  const engine = create();
  const player = engine.getCurrentPlayer();
  player.properties.push(1);
  Object.assign(engine.getTileRuntime(1), { ownerId: player.id, houses: 5 });
  const otherCities = BOARD_TILES.filter(tile => tile.type === 'PROPERTY' && tile.id !== 1);
  let remaining = usedHouses;
  for (const tile of otherCities) {
    const houses = Math.min(4, remaining);
    engine.getTileRuntime(tile.id).houses = houses;
    remaining -= houses;
  }
  const cash = player.cash;
  assert.equal(engine.canSellHouse(player.id, 1).success, true);
  assert.equal(engine.sellHouse(1).success, true);
  assert.equal(engine.getTileRuntime(1).houses, 4);
  assert.equal(engine.getTotalBuiltHouses(), usedHouses + 4);
  assert.equal(player.cash, cash + getTile(1).houseCost! / 2);
}

// Malformed bids must not poison the authoritative auction state.
{
  const engine = create();
  engine.startAuction(1);
  for (const amount of [NaN, Infinity, -1, 0.5]) {
    assert.equal(engine.bidAuction(amount).success, false);
    assert.equal(engine.getAuctionState()!.highestBid, 0);
  }
}

{
  const engine = create();
  engine.startAuction(1);
  for (const amount of [NaN, Infinity, -1, 0, 60_000.5]) {
    assert.equal(engine.bidAuction(amount).success, false);
    assert.equal(engine.getAuctionState()!.highestBid, 0);
  }
  assert.equal(engine.bidAuction(60_000).success, true);
}

console.log('✅ Review regressions: build/sell economics, free landing rewards, house/hotel inventory, malformed bids');

{
  const values = [0xffffffff, 0, 5, 7, 7];
  const entropy = mock.method(globalThis.crypto, 'getRandomValues', (buffer: Uint32Array) => {
    assert.ok(values.length > 0);
    buffer[0] = values.shift()!;
    return buffer;
  });
  try {
    const roller = new DiceRoller();
    const first = roller.roll();
    assert.deepEqual([first.die1, first.die2], [1, 6]);
    assert.equal(entropy.mock.callCount(), 3, 'Reject biased tail values and sample each die separately');
    const next = roller.roll();
    assert.deepEqual([next.die1, next.die2], [2, 2], 'Independent samples may give doubles');
    assert.equal(entropy.mock.callCount(), 5);
  } finally {
    entropy.mock.restore();
  }
}

for (const deck of ['CHANCE', 'COMMUNITY_CHEST'] as const) {
  let randomCalls = 0;
  const manager = new CardDeckManager(() => { randomCalls++; return .41; });
  const cards = deck === 'CHANCE' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
  for (let pass = 0; pass < 2; pass++) {
    const initialCalls = randomCalls;
    const drawCalls = initialCalls + (pass === 0 ? 0 : cards.length - 1);
    const seen = new Set<string>();
    for (let i = 0; i < cards.length; i++) {
      const card = manager.drawCard(deck);
      assert.ok(!seen.has(card.id), 'Every card is drawn once before reshuffling');
      seen.add(card.id);
      manager.returnCard(card);
      manager.returnCard(card);
      const saved = manager.exportState();
      const pile = deck === 'CHANCE' ? saved.chance : saved.chest;
      assert.equal(pile.at(-1), card.id);
      assert.equal(pile.length, cards.length, 'Repeated returns never duplicate a card');
      assert.equal(randomCalls, drawCalls, 'Shuffle only before the next full pass begins');
    }
    assert.deepEqual(seen, new Set(cards.map(card => card.id)));
  }
}
// Free landing construction can split a color group across owners. Another
// owner's buildings must not trap my liquidation or mortgage operations.
{
  const engine = create();
  engine.getPlayer('p1')!.properties.push(1);
  engine.getPlayer('p2')!.properties.push(3);
  engine.getTileRuntime(1).ownerId = 'p1';
  engine.getTileRuntime(3).ownerId = 'p2';
  engine.getTileRuntime(3).houses = 4;
  assert.equal(engine.canMortgageProperty('p1', 1).success, true);
  engine.getTileRuntime(1).houses = 1;
  assert.equal(engine.canMortgageProperty('p1', 1).success, true);
  assert.equal(engine.canSellHouse('p1', 1).success, true);
  engine.sellHouse(1);
  assert.equal(engine.mortgageProperty(1).success, true);
  assert.equal(engine.getTileRuntime(3).houses, 4);
}

// Bankruptcy removes one player while the remaining three continue normally.
{
  const engine = new MonopolyEngine([1, 2, 3, 4].map(id => ({ id: `p${id}`, name: `P${id}` })));
  engine.start();
  engine.getPlayer('p1')!.cash = 0;
  (engine as any).chargePlayerMoney(engine.getPlayer('p1'), 1000000, 'p2', 'RENT');
  assert.equal(engine.getPlayer('p1')!.isBankrupt, true);
  assert.equal(engine.isGameOver(), false);
  assert.equal(engine.getCurrentPlayer().id, 'p2');
  assert.equal(engine.getTurnPhase(), 'TURN_START');
}
