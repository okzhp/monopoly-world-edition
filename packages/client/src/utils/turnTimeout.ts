import { MonopolyEngine } from '@monopoly/core';

export interface DecisionContext {
  turnKey: string;
  key: string;
  actorId: string;
  kind: 'TURN' | 'AUCTION' | 'DEBT' | 'TRADE';
}

/** A normal turn keeps its budget across buying and asset management. Nested
 * decisions have their own responsible player and suspend the parent budget. */
export function getDecisionContext(engine: MonopolyEngine): DecisionContext | null {
  if (engine.isGameOver()) return null;
  const history = engine.getEventHistory();
  let turnSeq = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].type === 'TURN_START') { turnSeq = history[i].seq; break; }
  }
  const turnKey = `${engine.getCurrentPlayer().id}:${turnSeq}`;
  const trade = engine.getActiveTrade();
  if (trade?.status === 'PENDING') {
    return { turnKey, key: `${turnKey}:trade:${trade.id}`, actorId: trade.receiverId, kind: 'TRADE' };
  }
  const phase = engine.getTurnPhase();
  const auction = engine.getAuctionState();
  if (phase === 'AUCTION' && auction) {
    return { turnKey, key: `${turnKey}:auction:${auction.tileId}:${auction.currentBidderId}:${auction.highestBid}`,
      actorId: auction.currentBidderId, kind: 'AUCTION' };
  }
  const debt = engine.getDebtState();
  if (phase === 'BANKRUPTCY_CLEARING' && debt) {
    return { turnKey, key: `${turnKey}:debt:${debt.debtorId}:${debt.creditorId}:${debt.amount}`,
      actorId: debt.debtorId, kind: 'DEBT' };
  }
  if (['TURN_START', 'AWAITING_BUY_DECISION', 'ACTIONS_ALLOWED'].includes(phase)) {
    return { turnKey, key: turnKey, actorId: engine.getCurrentPlayer().id, kind: 'TURN' };
  }
  return null;
}

/** Clock independent of React and wall-clock APIs, so elapsed time is testable. */
export class ThinkingClock {
  private budgets = new Map<string, number>();
  private turnKey = '';
  private previousKey: string | null = null;
  private previousTime: number | null = null;
  private wasPaused = true;

  reset(context: DecisionContext, seconds: number): void {
    if (seconds > 0) this.budgets.set(context.key, seconds * 1000);
  }

  sample(context: DecisionContext | null, seconds: number, now: number, paused: boolean): number | null {
    if (this.previousTime !== null && this.previousKey && !this.wasPaused) {
      const remaining = this.budgets.get(this.previousKey);
      if (remaining !== undefined) this.budgets.set(this.previousKey, Math.max(0, remaining - Math.max(0, now - this.previousTime)));
    }
    this.previousTime = now;
    this.wasPaused = paused;
    this.previousKey = context?.key ?? null;
    if (!context || seconds <= 0) return null;
    if (this.turnKey !== context.turnKey) {
      this.budgets.clear();
      this.turnKey = context.turnKey;
    }
    if (!this.budgets.has(context.key)) this.budgets.set(context.key, seconds * 1000);
    return this.budgets.get(context.key)!;
  }
}

/** Safe local defaults, using the actual decision owner rather than assuming
 * the current turn player owns an auction, debt, or incoming trade. */
export function executeTimeout(engine: MonopolyEngine, rollDice = () => { engine.rollDice(); }): void {
  const context = getDecisionContext(engine);
  if (!context) return;
  if (context.kind === 'TRADE') { engine.rejectTrade(context.actorId); return; }
  if (context.kind === 'AUCTION') { engine.passAuction(); return; }
  if (context.kind === 'DEBT') {
    const debt = engine.getDebtState()!;
    const debtor = engine.getPlayer(debt.debtorId)!;
    // At most 22*5 buildings and 28 mortgages; no queued debt is processed here.
    for (let step = 0; step < 160; step++) {
      if (debtor.cash >= debt.amount) { engine.resolveDebt(); return; }
      const house = debtor.properties.find(id => engine.canSellHouse(debtor.id, id).success);
      if (house !== undefined) { engine.sellHouse(house); continue; }
      const property = debtor.properties.find(id => engine.canMortgageProperty(debtor.id, id).success);
      if (property !== undefined) { engine.mortgageProperty(property); continue; }
      engine.bankrupt();
      return;
    }
    return;
  }
  switch (engine.getTurnPhase()) {
    case 'TURN_START': rollDice(); break;
    case 'AWAITING_BUY_DECISION': engine.passProperty(); break;
    case 'ACTIONS_ALLOWED': engine.endTurn(); break;
  }
}
