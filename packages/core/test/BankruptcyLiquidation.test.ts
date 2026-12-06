import assert from 'node:assert/strict';
import { MonopolyEngine, calculateMortgageValue, getTile } from '../dist/index.js';

const create = (freeParkingPool = false) => {
  const e = new MonopolyEngine([1, 2, 3, 4].map(n => ({ id: `p${n}`, name: `P${n}` })), { freeParkingPool });
  e.start(); return e;
};
const own = (e: MonopolyEngine, tileId: number, houses = 0, mortgaged = false, playerId = 'p1') => {
  e.getPlayer(playerId)!.properties.push(tileId);
  Object.assign(e.getTileRuntime(tileId), { ownerId: playerId, houses, isMortgaged: mortgaged,
    ...(mortgaged ? { mortgagePrincipal: calculateMortgageValue(getTile(tileId), houses) } : {}) });
};
const charge = (e: MonopolyEngine, amount: number, creditor = 'p2', source = 'RENT', debtor = 'p1') =>
  (e as any).chargePlayerMoney(e.getPlayer(debtor), amount, creditor, source);
const released = (e: MonopolyEngine, id: number) => {
  const t = e.getTileRuntime(id);
  assert.equal(t.ownerId, null); assert.equal(t.houses, 0); assert.equal(t.isMortgaged, false);
  assert.equal(t.mortgagePrincipal, undefined);
};

// User example: $50 cash + a $100 mortgage repays $150 of a $500 debt.
{
  const e = create(), p = e.getPlayer('p1')!, recipient = e.getPlayer('p2')!;
  own(e, 5); p.cash = 500_000;
  const cash = recipient.cash;
  let bankruptcySnapshot: ReturnType<typeof e.getSnapshot> | undefined;
  e.on(ev => { if (ev.type === 'BANKRUPT') bankruptcySnapshot = e.getSnapshot(); });
  charge(e, 5_000_000);
  assert.equal(recipient.cash, cash + 1_500_000); assert.equal(p.cash, 0); assert.equal(p.isBankrupt, true);
  released(e, 5); assert.deepEqual(recipient.properties, []);
  const mortgages = e.getEventHistory().filter(ev => ev.type === 'PROPERTY_MORTGAGED');
  assert.equal(mortgages.length, 1); assert.equal(mortgages[0].data?.mortgageValue, 1_000_000);
  const bankruptcy = e.getEventHistory().find(ev => ev.type === 'BANKRUPT')!;
  assert.equal(bankruptcy.data?.amount, 1_500_000);
  assert.ok(mortgages[0].seq < bankruptcy.seq);
  assert.equal(bankruptcySnapshot!.tiles[5].ownerId, null, 'The bankruptcy frame already contains the final public ownership');
  assert.equal(bankruptcySnapshot!.players[1].cash, cash + 1_500_000);
}

// All four mortgage bands and building levels use the whole-property price exactly once.
for (const tileId of [1, 11, 21, 31]) for (let houses = 0; houses <= 5; houses++) {
  const e = create(), p = e.getPlayer('p1')!, recipient = e.getPlayer('p2')!;
  own(e, tileId, houses); p.cash = 500_000;
  const cash = recipient.cash, expected = e.calculateLiquidationValue(p);
  charge(e, 100_000_000);
  assert.equal(recipient.cash - cash, expected, 'Do not add a separate building sale refund');
  released(e, tileId);
}

// City, train station and utility collateral all participate; already-mortgaged collateral does not.
{
  const e = create(), p = e.getPlayer('p1')!, recipient = e.getPlayer('p2')!;
  own(e, 1, 3); own(e, 5); own(e, 12); own(e, 39, 5); own(e, 3, 4, true); p.cash = 500_000;
  const cash = recipient.cash, expected = e.calculateLiquidationValue(p);
  charge(e, 100_000_000);
  assert.equal(recipient.cash - cash, expected);
  assert.equal(e.getEventHistory().filter(ev => ev.type === 'PROPERTY_MORTGAGED').length, 4);
  for (const id of [1, 3, 5, 12, 39]) released(e, id);
}

// Manual bankruptcy and debt-time surrender clear all collateral, but never overpay the creditor.
for (const surrender of [false, true]) {
  const e = create(), p = e.getPlayer('p1')!, recipient = e.getPlayer('p2')!;
  own(e, 5); p.cash = 500_000; const cash = recipient.cash;
  charge(e, 800_000);
  assert.equal(e.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  assert.equal((surrender ? e.surrender(p.id) : e.bankrupt()).success, true);
  assert.equal(recipient.cash, cash + 800_000); released(e, 5);
  assert.equal(e.getEventHistory().filter(ev => ev.type === 'PROPERTY_MORTGAGED').length, 1);
}

// A recoverable debt still permits normal repayment without eliminating the debtor.
{
  const e = create(), p = e.getPlayer('p1')!, recipient = e.getPlayer('p2')!;
  own(e, 5); p.cash = 500_000; const cash = recipient.cash;
  charge(e, 1_200_000);
  assert.equal(e.mortgageProperty(5).success, true); assert.equal(e.resolveDebt().success, true);
  assert.equal(p.isBankrupt, false); assert.equal(p.cash, 300_000);
  assert.equal(e.getTileRuntime(5).ownerId, p.id); assert.equal(e.getTileRuntime(5).isMortgaged, true);
  assert.equal(recipient.cash, cash + 1_200_000);
}

// Only money actually paid for taxes/bank card fees enters the optional free-parking pool.
for (const enabled of [false, true]) for (const source of ['TAX', 'CARD', 'BAIL']) {
  const e = create(enabled), p = e.getPlayer('p1')!; own(e, 5); p.cash = 500_000;
  charge(e, 5_000_000, 'BANK', source);
  assert.equal(e.getFreeParkingPool(), enabled && source !== 'BAIL' ? 1_500_000 : 0);
  released(e, 5);
}

// Distributing a partial payment to all players preserves every integer currency unit.
{
  const e = create(), p = e.getPlayer('p1')!; own(e, 5); p.cash = 500_001;
  const before = e.getAllPlayers().slice(1).map(q => q.cash);
  charge(e, 5_000_000, 'PLAYERS', 'CARD');
  const received = e.getAllPlayers().slice(1).map((q, i) => q.cash - before[i]);
  assert.equal(received.reduce((sum, amount) => sum + amount, 0), 1_500_001);
  assert.equal(Math.max(...received) - Math.min(...received), 1);
}

// Settle this debtor's queued debts in order without removing another debtor's pending claim.
{
  const e = create(), p = e.getPlayer('p2')!, p1 = e.getPlayer('p1')!, p3 = e.getPlayer('p3')!;
  own(e, 5, 0, false, 'p2'); own(e, 39, 0, false, 'p4'); p.cash = 500_000; e.getPlayer('p4')!.cash = 0;
  (e as any).turnPhase = 'ACTIONS_ALLOWED';
  const cash1 = p1.cash, cash3 = p3.cash;
  charge(e, 800_000, 'p1', 'CARD', 'p2');
  charge(e, 1_000_000, 'p3', 'CARD', 'p2');
  charge(e, 1_000_000, 'p1', 'CARD', 'p4');
  assert.equal(e.bankrupt().success, true);
  assert.equal(p1.cash, cash1 + 800_000); assert.equal(p3.cash, cash3 + 700_000);
  assert.equal(e.getDebtState()?.debtorId, 'p4'); assert.equal(e.getCurrentPlayer().id, 'p1');
  assert.equal(e.getDebtQueue().length, 0);
  assert.equal(e.mortgageProperty(39).success, true); assert.equal(e.resolveDebt().success, true);
  assert.equal(p1.cash, cash1 + 1_800_000); assert.equal(e.getTurnPhase(), 'ACTIONS_ALLOWED');
}

// A voluntary surrender with no debt releases land without creating a liquidation payment.
{
  const e = create(true), p = e.getPlayer('p1')!; own(e, 5); p.cash = 500_000;
  const cash = e.getPlayer('p2')!.cash;
  assert.equal(e.surrender().success, true); released(e, 5);
  assert.equal(e.getPlayer('p2')!.cash, cash); assert.equal(e.getFreeParkingPool(), 0);
  assert.equal(e.getEventHistory().some(ev => ev.type === 'PROPERTY_MORTGAGED'), false);
}
console.log('✅ Bankruptcy: mortgage all assets before repayment, full building collateral, no double count/overpayment, queued debts and public land');
