import assert from 'node:assert/strict';
import { mock } from 'node:test';
import './Timeout.test.js';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MonopolyEngine } from '@monopoly/core';
import { App } from '../src/App.js';
import { AuctionModal } from '../src/components/AuctionModal.js';
import { TradeModal } from '../src/components/TradeModal.js';
import { fromDisplayMoney, toDisplayMoney, computeBoardLayout, FIXED_BOARD_SIZE, FIXED_COLUMN_WIDTH } from '../src/utils/boardLayout.js';
import { soundFx } from '../src/utils/audio.js';
import { LocalAIAgent } from '../src/ai/LocalAI.js';

const container = document.getElementById('root')!;
let root = createRoot(container);
const button = (text: string) => {
  const found = [...container.querySelectorAll('button')].find((item) => item.textContent?.includes(text));
  assert.ok(found, `Missing button: ${text}`);
  return found;
};
const reset = async () => { await act(() => root.unmount()); root = createRoot(container); };
for (const method of ['playBuy', 'playCash', 'playJail', 'playDice', 'playStep'] as const) (soundFx as any)[method] = () => {};

// Mount the real App so regressions in actor selection reach rendered buttons.
const originalStart = MonopolyEngine.prototype.start;
let captured!: MonopolyEngine;
let prepare: (engine: MonopolyEngine) => void;
MonopolyEngine.prototype.start = function () {
  originalStart.call(this);
  captured = this;
  for (const player of this.getAllPlayers()) (player as any).isAI = false;
  prepare(this);
};
try {
  prepare = () => {};
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  const persistentButtons = container.querySelector('[data-testid="mortgage-actions"]')!.querySelectorAll('button');
  assert.equal(persistentButtons.length, 2);
  assert.equal(persistentButtons[0].textContent!.trim(), '抵押');
  assert.equal(persistentButtons[1].textContent!.trim(), '赎回');
  assert.equal(persistentButtons[0].disabled, true);
  assert.equal(persistentButtons[1].disabled, true);
  assert.ok(container.querySelector('[data-testid="dice-panel"]')!.textContent!.includes('P1'));
  assert.ok(!container.textContent!.includes('玩家 1 (人类)'));
  assert.ok(!container.textContent!.includes('电脑 2 (AI)'));
  assert.ok(!container.querySelector('[data-testid="dice-center"]')!.textContent!.includes('大富翁'));
  const rollsBefore = captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length;
  await act(() => { button('掷骰子移动').click(); button('掷骰子移动').click(); });
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 2);
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, rollsBefore);
  const face = container.querySelector('[data-testid="dice-cube"]')!.getAttribute('data-value');
  await act(() => mock.timers.tick(70));
  assert.notEqual(container.querySelector('[data-testid="dice-cube"]')!.getAttribute('data-value'), face);
  await act(() => mock.timers.tick(630));
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 0);
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, rollsBefore + 1);
  assert.ok(container.querySelector('[data-testid="action-popup"]'));
  await act(() => mock.timers.tick(1999));
  assert.ok(container.querySelector('[data-testid="action-popup"]'));
  await act(() => mock.timers.tick(1));
  assert.equal(container.querySelector('[data-testid="action-popup"]'), null);
  await reset();
  mock.timers.reset();

  prepare = engine => { (engine.config as any).turnTimeoutSeconds = 1; (engine as any).turnPhase = 'ACTIONS_ALLOWED'; };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(), '1s');
  assert.ok(container.querySelector('[data-testid="dice-panel"]')!.contains(container.querySelector('[role="timer"]')));
  await act(() => mock.timers.tick(1000));
  assert.equal(captured.getCurrentPlayer().id, 'p2', 'A local human turn really expires');
  await act(() => mock.timers.tick(100));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(), '1s');
  await reset();
  mock.timers.reset();

  // A single expired turn rolls and then ends, without a second timeout notice.
  prepare = engine => {
    (engine.config as any).turnTimeoutSeconds = 1;
    (engine as any).rollDice = () => {
      (engine as any).turnPhase = 'ACTIONS_ALLOWED';
      const roll = { die1: 2, die2: 3, total: 5, isDoubles: false };
      (engine as any).emit('DICE_ROLLED', '测试投骰', { playerId: 'p1', roll });
      return roll;
    };
  };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  await act(() => mock.timers.tick(1000));
  assert.match(container.querySelector('[data-testid="action-popup"]')!.textContent!, /P1 超时/);
  await act(() => mock.timers.tick(700));
  await act(() => mock.timers.tick(100));
  assert.equal(captured.getCurrentPlayer().id, 'p2');
  assert.doesNotMatch(container.querySelector('[data-testid="action-popup"]')!.textContent!, /超时/);
  await reset();
  mock.timers.reset();

  prepare = (engine) => {
    engine.getCurrentPlayer().properties.push(1);
    engine.getTileRuntime(1).ownerId = engine.getCurrentPlayer().id;
  };
  await act(() => root.render(<App />));
  assert.equal(button('抵押').disabled, false, 'Mortgage is available at TURN_START with valid property');
  assert.equal(button('赎回').disabled, true);
  await act(() => button('抵押').click());
  assert.ok(button('取消抵押'));
  await act(() => captured.mortgageProperty(1));
  assert.equal(button('抵押').disabled, true);
  assert.equal(button('赎回').disabled, false, 'Unmortgage stays visible and becomes enabled after a mortgage');
  await reset();

  prepare = (engine) => { engine.startAuction(1); engine.bidAuction(60_000); };
  await act(() => root.render(<App />));
  assert.equal(captured.getCurrentPlayer().id, 'p1');
  assert.equal(captured.getAuctionState()!.currentBidderId, 'p2');
  assert.equal(button('确认叫价').disabled, false);
  assert.equal(button('弃权退出').disabled, false);
  await act(() => button('确认叫价').click());
  assert.equal(captured.getAuctionState()!.highestBidderId, 'p2');
  await reset();

  prepare = (engine) => {
    const debtor = engine.getPlayer('p2')!;
    debtor.cash = 0;
    debtor.properties.push(1);
    engine.getTileRuntime(1).ownerId = debtor.id;
    (engine as any).chargePlayerMoney(debtor, 250_000, 'p1', 'CARD');
  };
  await act(() => root.render(<App />));
  assert.equal(captured.getDebtState()!.debtorId, 'p2');
  const debtPanel = container.querySelector('[data-testid="debt-actions"]')!;
  assert.ok(container.querySelector('[data-testid="dice-panel"]')!.contains(debtPanel));
  assert.ok(!container.textContent!.includes('债务催告与破产清算'));
  assert.match(container.querySelector('[data-player-id="p2"]')!.textContent!, /\$-25/);
  assert.equal(button('抵押所选地产').disabled, false);
  await act(() => button('抵押所选地产').click());
  assert.equal(button('偿还债务').disabled, false);
  assert.ok(!container.textContent!.includes('确认抵押'));
  await act(() => button('偿还债务').click());
  assert.equal(captured.getDebtState(), null);
  assert.equal(captured.getPlayer('p2')!.cash, 50_000);
  await reset();

  // Color-group buildings must not expose invalid mortgage targets on the map.
  prepare = (engine) => {
    const player = engine.getCurrentPlayer();
    player.properties.push(1, 3);
    engine.getTileRuntime(1).ownerId = player.id;
    engine.getTileRuntime(3).ownerId = player.id;
    engine.getTileRuntime(3).houses = 1;
    (engine as any).turnPhase = 'ACTIONS_ALLOWED';
  };
  await act(() => root.render(<App />));
  const mortgageButton = [...container.querySelectorAll('button')].find((item) => item.textContent?.includes('抵押'));
  assert.ok(!mortgageButton || mortgageButton.disabled, 'Cannot mortgage an empty tile while its color group has buildings');
  await reset();
} finally {
  MonopolyEngine.prototype.start = originalStart;
}

// Render and edit the actual cash fields; $100 must submit 1,000,000 engine units.
const engine = new MonopolyEngine([{ id: 'p1', name: '一' }, { id: 'p2', name: '二' }], { allowTrading: true });
engine.start();
(engine as any).turnPhase = 'ACTIONS_ALLOWED';
let submitted: any;
await act(() => root.render(<TradeModal currentPlayer={engine.getCurrentPlayer()} players={engine.getAllPlayers()} tiles={engine.getAllTileRuntimes()} engine={engine} activeTrade={null} onClose={() => {}} onProposeTrade={(data) => { submitted = data; }} onAcceptTrade={() => {}} onRejectTrade={() => {}} onCounterTrade={() => {}} onCancelTrade={() => {}} />));
const input = container.querySelector('input[type="number"]') as HTMLInputElement;
assert.equal(input.max, '1500');
await act(() => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, '100');
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
});
await act(() => button('发送交易提议').click());
assert.equal(submitted.offeredCash, 1_000_000);
await reset();

engine.startAuction(1);
await act(() => root.render(<AuctionModal auction={engine.getAuctionState()!} players={engine.getAllPlayers()} onBid={(value) => { submitted = value; }} onPass={() => {}} />));
assert.equal((container.querySelector('input') as HTMLInputElement).value, '6');
await act(() => button('确认叫价').click());
assert.equal(submitted, 60_000);
assert.equal(fromDisplayMoney(100), 1_000_000);
assert.equal(toDisplayMoney(1_000_000), 100);

await reset();
// Real setup -> four-player team game -> teammate landing -> popup and team result.
MonopolyEngine.prototype.start = function () {
  originalStart.call(this);
  captured = this;
  if (this.config.gameMode === 'TEAM_2V2') {
    this.getTileRuntime(1).ownerId = 'p3';
    this.getPlayer('p3')!.properties.push(1);
  }
};
try {
  await act(() => root.render(<App />));
  assert.equal(container.querySelectorAll('[data-testid="players-left"] [data-player-id]').length, 1);
  assert.equal(container.querySelectorAll('[data-testid="players-right"] [data-player-id]').length, 1);
  assert.ok(container.querySelector('[data-testid="dice-center"]')!.contains(button('掷骰子移动')));
  await act(() => button('开局设置').click());
  assert.ok(![...container.querySelectorAll('button')].some((item) => /^\s*[56]\s*人\s*$/.test(item.textContent!)));
  await act(() => button('2v2 团队对战').click());
  const teamSelects = container.querySelectorAll('select[aria-label$="的队伍"]');
  assert.equal(teamSelects.length, 4);
  await act(() => {
    (teamSelects[1] as HTMLSelectElement).value = 'A';
    teamSelects[1].dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  assert.equal(button('开启新对局').disabled, true, 'Three vs one must be rejected');
  await act(() => {
    (teamSelects[1] as HTMLSelectElement).value = 'B';
    teamSelects[1].dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await act(() => button('开启新对局').click());
  assert.equal(captured.config.gameMode, 'TEAM_2V2');
  assert.equal(captured.getAllPlayers().length, 4);
  for (const side of ['left', 'right']) assert.equal(container.querySelectorAll(`[data-testid="players-${side}"] [data-player-id]`).length, 2);
  assert.ok(container.querySelector('[data-testid="players-left"] [data-player-id="p3"]'));
  await act(() => (captured as any).resolveTileLanding(captured.getCurrentPlayer(), 1, 7));
  assert.equal(captured.getTileRuntime(1).houses, 1);
  assert.match(container.textContent!, /P1 为队友 P3.*免费加盖/);
  await act(() => {
    captured.getPlayer('p2')!.isBankrupt = true;
    captured.getPlayer('p4')!.isBankrupt = true;
    (captured as any).checkGameOverConditions();
  });
  assert.match(container.textContent!, /A 队获胜/);
} finally {
  MonopolyEngine.prototype.start = originalStart;
}

// Rectangular geometry: equal row widths, square corners, continuous hit rectangles.
const rects = computeBoardLayout(1500, 900);
const fixedRects = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height);
assert.ok(Math.abs(fixedRects[1].width - FIXED_COLUMN_WIDTH) < 1e-9);
assert.equal(FIXED_COLUMN_WIDTH, ((1050 * 1.55 - 2 * Math.round(1050 * 0.138)) / 9) * 0.75);
assert.equal(rects.length, 40);
assert.equal(rects[0].width, rects[0].height);
assert.ok(rects[1].width > computeBoardLayout(900)[1].width);
for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 21, 22, 23, 24, 25, 26, 27, 28, 29]) assert.equal(rects[id].width, rects[1].width);
for (const rect of rects) {
  assert.ok(rect.x >= -0.001 && rect.y >= -0.001);
  assert.ok(rect.x + rect.width <= 1500.001 && rect.y + rect.height <= 900.001);
}
let seed = 424242;
const teamAI = new MonopolyEngine(Array.from({ length: 4 }, (_, i) => ({ id: `ai${i}`, name: `AI${i}`, isAI: true })), {
  gameMode: 'TEAM_2V2', victoryCondition: 'MAX_TURNS', maxTurnLimit: 20,
}, () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; });
teamAI.start();
for (let step = 0; step < 2000 && !teamAI.isGameOver(); step++) assert.equal(LocalAIAgent.executeStep(teamAI), true);
assert.equal(teamAI.isGameOver(), true);
assert.ok(teamAI.getSnapshot().winnerTeamId);
await act(() => root.unmount());
console.log('✅ Mounted UI regressions: auction/debt/cash, centered player groups, 2v2 setup/upgrade popup/winner, rectangular geometry');
