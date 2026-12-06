import assert from 'node:assert/strict';
import { createModel } from '../src/three/models.js';
import { Box3 } from 'three';
import { mock } from 'node:test';
import './Timeout.test.js';
import './MapSample.test.js';
import './EventPresentation.test.js';
import './AnimatedMoney.test.js';
import './MobileLayout.test.js';
import './DiceHaptics.test.js';
import './ScreenAwake.test.js';
import './Invitation.test.js';
import './SurrenderAndLogs.test.js';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MonopolyEngine } from '@monopoly/core';
import { App } from '../src/App.js';
import { AuctionModal } from '../src/components/AuctionModal.js';
import { TradeModal } from '../src/components/TradeModal.js';
import { HouseRuleHelp } from '../src/components/HouseRuleHelp.js';
import { PlayerCard } from '../src/components/PlayerCard.js';
import { fromDisplayMoney, toDisplayMoney, computeBoardLayout, getTokenPlacement, getOwnershipMarkLayout, FIXED_BOARD_SIZE, FIXED_COLUMN_WIDTH } from '../src/utils/boardLayout.js';
import { soundFx } from '../src/utils/audio.js';
import { LocalAIAgent } from '../src/ai/LocalAI.js';

const container = document.getElementById('root')!;
for(const tile of computeBoardLayout(FIXED_BOARD_SIZE.width,FIXED_BOARD_SIZE.height)){
  for(const mark of Object.values(getOwnershipMarkLayout(tile))){
    assert.ok(mark.x>=tile.x&&mark.y>=tile.y&&mark.x+mark.width<=tile.x+tile.width&&mark.y+mark.height<=tile.y+tile.height,'Ownership marks stay inside every tile');
    assert.equal(Math.min(mark.width, mark.height), 10);
  }
}
for (const kind of ['knight','house','hotel','dice'] as const) {
  const model=createModel(kind,'#ef4444');
  const bounds=new Box3().setFromObject(model);
  assert.ok(bounds.max.y-bounds.min.y>.8 && bounds.max.z-bounds.min.z>.3, `${kind} has real volumetric geometry`);
  assert.ok(model.children.some(child=>(child as any).isMesh));
}
let root = createRoot(container);
const button = (text: string) => {
  const found = [...container.querySelectorAll('button')].find((item) => item.textContent?.includes(text));
  assert.ok(found, `Missing button: ${text}`);
  return found;
};
const diceButton = () => container.querySelector<HTMLButtonElement>('.dice-roll-target')!;
const mortgageActions = () => container.querySelector('[data-testid="mortgage-action"],[data-testid="redeem-action"]');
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
  prepare = engine => { (engine.config as any).turnTimeoutSeconds=0; };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(()=>root.render(<App/>));
  await act(()=>diceButton().click());
  await act(()=>mock.timers.tick(200));
  await act(()=>container.querySelector<HTMLButtonElement>('button[aria-label="暂停游戏"]')!.click());
  await act(()=>mock.timers.tick(1000));
  assert.equal(captured.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length,0,'Paused roll does not commit');
  await act(()=>container.querySelector<HTMLButtonElement>('button[aria-label="继续游戏"]')!.click());
  await act(()=>mock.timers.tick(500));
  assert.equal(captured.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length,1,'Resumed roll commits once');
  await reset();mock.timers.reset();
  prepare = engine => {
    (engine.config as any).turnTimeoutSeconds=0;
    Object.assign(engine.getCurrentPlayer(),{inJail:true,position:10,cash:1_000_001});
  };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(()=>root.render(<App/>));
  assert.equal(button('交保释金 ($100)').disabled,false);
  await act(()=>container.querySelector<HTMLButtonElement>('[aria-label="P1托管"]')!.click());
  await act(()=>mock.timers.tick(750));
  assert.equal(captured.getCurrentPlayer().inJail,false,'Local takeover pays before starting a jail dice animation');
  assert.equal(captured.getCurrentPlayer().cash,1);
  assert.equal(captured.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length,0);
  await reset();mock.timers.reset();
  prepare = e => e.diceRoller.enqueueRoll(1,2);
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  assert.equal(mortgageActions(), null, 'Unavailable property actions are hidden');
  assert.equal(container.querySelector('[data-testid="thinking-countdown"]')?.textContent, '18s');
  assert.equal(container.querySelector('.dice-phase-label'), null);
  assert.ok(!container.textContent!.includes('玩家 1 (人类)'));
  assert.ok(!container.textContent!.includes('电脑 2 (AI)'));
  assert.ok(!container.querySelector('[data-testid="dice-center"]')!.textContent!.includes('大富翁'));
  const rollsBefore = captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length;
  await act(() => {
    const dice = container.querySelectorAll<HTMLButtonElement>('.dice-roll-target');
    assert.equal(dice.length, 2);
    dice[0].click(); dice[1].click();
  });
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 2);
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, rollsBefore);
  const face = container.querySelector('[data-testid="dice-cube"]')!.getAttribute('data-value');
  await act(() => mock.timers.tick(70));
  assert.equal(container.querySelector('[data-testid="dice-cube"]')!.getAttribute('data-value'), face, 'The model rotates visually before committing the single engine result');
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 2);
  await act(() => mock.timers.tick(630));
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 0);
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, rollsBefore + 1);
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent?.trim(), '【P1】前进到夏威夷', 'The move notice appears as the dice finish');
  assert.equal(container.querySelector('[role="dialog"][aria-label^="购买"]')?.textContent, undefined);
  await act(()=>mock.timers.tick(700));
  await act(() => [...container.querySelectorAll<HTMLButtonElement>('[role="dialog"][aria-label^="购买"] button')]
    .find(item => item.textContent?.trim() === '购买')!.click());
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent?.trim(), '【P1】购买夏威夷');
  assert.equal(container.querySelector<HTMLElement>('.action-popup-animation')!.style.animationDuration,'700ms');
  await act(() => mock.timers.tick(699));
  assert.ok(container.querySelector('[data-testid="action-popup"]'));
  await act(() => mock.timers.tick(1));
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent, undefined);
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

  // An expired turn switches to managed play and completes without a log popup.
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
  assert.ok(container.querySelector('[data-player-id="p1"] [aria-label="托管中"]'));
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent, undefined);
  await act(() => mock.timers.tick(700));
  await act(() => mock.timers.tick(750));
  assert.equal(captured.getCurrentPlayer().id, 'p2');
  assert.doesNotMatch(container.querySelector('[data-testid="action-popup"]')?.textContent??'', /超时/);
  await reset();
  mock.timers.reset();

  // One click commits the bonus-roll transition and starts the dice animation.
  prepare = engine => { (engine as any).turnPhase = 'ACTIONS_ALLOWED'; (engine as any).mustRollAgain = true; engine.diceRoller.enqueueRoll(1,1); };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  await act(() => diceButton().click());
  assert.equal(container.querySelectorAll('[data-rolling="true"]').length, 2);
  assert.equal(captured.getTurnPhase(), 'TURN_START');
  await act(() => mock.timers.tick(700));
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, 1);
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent?.trim(), '【P1】前进到命运');
  assert.doesNotMatch(container.querySelector('[data-testid="dice-panel"]')!.textContent!, /1\/3|总计点数/);
  await reset();
  mock.timers.reset();

  // Successful operations renew the deadline; rejected operations do not.
  prepare = engine => { engine.getCurrentPlayer().properties.push(1); engine.getTileRuntime(1).ownerId = 'p1'; };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  await act(() => mock.timers.tick(6000));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(), '12s');
  await act(() => captured.mortgageProperty(1));
  await act(() => mock.timers.tick(100));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(), '18s');
  await act(() => assert.equal(captured.mortgageProperty(1).success, false));
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent, undefined);
  await act(()=>mock.timers.tick(1000));
  await act(()=>assert.equal(captured.mortgageProperty(1).success,false));
  await act(()=>mock.timers.tick(1000));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(),'16s','Rejected actions do not reset the resumed clock');
  await act(() => captured.unmortgageProperty(1));
  await act(() => mock.timers.tick(100));
  assert.equal(container.querySelector('[role="timer"]')!.textContent!.trim(), '18s');
  await reset();
  mock.timers.reset();

  // Only the active human seat controls its own automation. Managed humans
  // share the real AI purchasing policy, and cancellation stops queued steps.
  prepare = engine => {
    (engine as any).rollDice = () => {
      engine.getCurrentPlayer().position = 1;
      (engine as any).turnPhase = 'AWAITING_BUY_DECISION';
      const roll = { die1: 2, die2: 3, total: 5, isDoubles: false };
      (engine as any).emit('DICE_ROLLED', '测试投骰', { playerId: 'p1', roll });
      return roll;
    };
  };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  await act(() => root.render(<App />));
  const ownToggle = () => container.querySelector<HTMLButtonElement>('.operation-managed button[aria-label^="P1"][aria-label$="托管"]')!;
  const p2Toggle = () => container.querySelector<HTMLButtonElement>('.operation-managed button[aria-label^="P2"][aria-label$="托管"]')!;
  const openManagedMenu = () => container.querySelector<HTMLElement>('[aria-label="选择托管玩家"]')!.click();
  assert.ok(container.querySelector('.operation-managed > details'));
  // Both human seats keep independent controls in the operation panel.

  assert.equal(container.querySelectorAll('.operation-managed button[aria-label^="P1"][aria-label$="托管"]').length, 1);
  assert.equal(container.querySelectorAll('.operation-managed button[aria-label^="P2"][aria-label$="托管"]').length, 1);
  // 玩家2托管后可以成功取消托管
  await act(() => { openManagedMenu(); p2Toggle().click(); });
  assert.equal(p2Toggle().textContent!.trim(), 'P2 取消托管');
  assert.equal(container.querySelector('[data-player-id="p2"]')!.getAttribute('data-managed'), 'true');
  await act(() => { openManagedMenu(); p2Toggle().click(); });
  assert.equal(p2Toggle().textContent!.trim(), 'P2 托管');
  assert.equal(p2Toggle().getAttribute('aria-label'), 'P2托管');
  assert.equal(container.querySelector('[data-player-id="p2"]')!.getAttribute('data-managed'), 'false');
  await act(() => { openManagedMenu(); ownToggle().click(); });
  assert.equal(ownToggle().textContent!.trim(), 'P1 取消托管');
  await act(() => { openManagedMenu(); ownToggle().click(); });
  await act(() => mock.timers.tick(1000));
  assert.equal(captured.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, 0);
  assert.equal(container.querySelector('[data-player-id="p1"]')!.getAttribute('data-managed'), 'false');
  await act(() => { openManagedMenu(); ownToggle().click(); });
  await act(() => mock.timers.tick(750));
  await act(() => mock.timers.tick(700));
  await act(() => mock.timers.tick(750));
  assert.equal(captured.getTileRuntime(1).ownerId, 'p1', 'Managed human buys using the same AI budget policy');
  await act(() => { openManagedMenu(); ownToggle().click(); });
  assert.equal(container.querySelector('[data-player-id="p1"]')!.getAttribute('data-managed'), 'false');
  await act(() => button('开局设置').click());
  const funds = container.querySelector('select[aria-label="初始资金"]') as HTMLSelectElement;
  assert.equal(funds.options.length, 1);
  assert.equal(funds.value, '8000000');
  assert.equal((container.querySelector('select[aria-label="回合思考时长"]') as HTMLSelectElement).value, '18');
  await act(() => button('开启新对局').click());
  assert.equal(container.querySelector('[data-player-id="p1"]')!.getAttribute('data-managed'), 'false');
  await reset();
  mock.timers.reset();

  prepare = (engine) => {
    engine.getCurrentPlayer().properties.push(1);
    engine.getTileRuntime(1).ownerId = engine.getCurrentPlayer().id;
  };
  await act(() => root.render(<App />));
  assert.equal(button('抵押').disabled, false, 'Mortgage is available at TURN_START with valid property');
  assert.equal(mortgageActions()?.textContent?.includes('赎回'), false);
  await act(() => button('抵押').click());
  assert.ok(button('取消抵押'));
  await act(() => captured.mortgageProperty(1));
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent, undefined);
  assert.equal(button('赎回').disabled, false, 'Unmortgage is available immediately after mortgage');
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
    debtor.properties.push(1, 3);
    engine.getTileRuntime(1).ownerId = debtor.id;
    engine.getTileRuntime(3).ownerId = debtor.id;
    (engine as any).chargePlayerMoney(debtor, 550_000, 'p1', 'CARD');
  };
  await act(() => root.render(<App />));
  assert.equal(captured.getDebtState()!.debtorId, 'p2');
  const debtPanel = container.querySelector('[data-testid="debt-actions"]')!;
  assert.ok(container.querySelector('[data-testid="dice-panel"]')!.contains(debtPanel));
  assert.ok(!container.textContent!.includes('债务催告与破产清算'));
  assert.match(container.querySelector('[data-player-id="p2"]')!.textContent!, /-55\//);
  assert.ok(!container.querySelector('[aria-label="筹资地产"]'));
  const clickDebtTile = async (id: number) => {
    const canvas = container.querySelector<HTMLCanvasElement>('[data-testid="board-canvas"]')!;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, ...FIXED_BOARD_SIZE }) as DOMRect;
    const tile = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height).find(t => t.id === id)!;
    await act(() => canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: tile.x + tile.width / 2, clientY: tile.y + tile.height / 2 })));
  };
  await clickDebtTile(1);
  assert.ok(container.querySelector('[role="dialog"][aria-label="抵押地产确认"]'));
  assert.equal(container.querySelector('[aria-label="抵押地产确认"] .deed-confirm')?.textContent, '确认');
  assert.equal(captured.getTileRuntime(1).isMortgaged, false, 'Selecting a highlighted tile only opens confirmation');
  await act(() => [...container.querySelectorAll<HTMLButtonElement>('[aria-label="抵押地产确认"] button')].find(b => b.textContent?.trim() === '取消')!.click());
  assert.equal(captured.getTileRuntime(1).isMortgaged, false);
  await clickDebtTile(1);
  const creditorCash = captured.getPlayer('p1')!.cash;
  await act(() => container.querySelector<HTMLButtonElement>('[aria-label="抵押地产确认"] .deed-confirm')!.click());
  await act(()=>new Promise(resolve=>setTimeout(resolve,2100)));
  assert.match(container.querySelector('[data-testid="debt-actions"]')!.textContent!, /剩余欠款 \$25/);
  await clickDebtTile(3);
  await act(() => container.querySelector<HTMLButtonElement>('[aria-label="抵押地产确认"] .deed-confirm')!.click());
  assert.equal(captured.getDebtState(), null);
  assert.equal(captured.getPlayer('p2')!.cash, 50_000);
  assert.equal(captured.getPlayer('p1')!.cash, creditorCash + 550_000, 'Debt is transferred exactly once without a separate repay action');
  assert.ok(!container.textContent!.includes('偿还债务'));
  await reset();

  // 同色组内存在房屋时，严格禁止抵押（必须先全部拆除）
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
  assert.ok(mortgageButton && !mortgageButton.disabled, 'Same-group buildings allow whole collateral');
  await reset();
} finally {
  MonopolyEngine.prototype.start = originalStart;
}

// Render and edit the actual cash fields; $1000 must submit 1,000,000 engine units.
const engine = new MonopolyEngine([{ id: 'p1', name: '一' }, { id: 'p2', name: '二' }], { allowTrading: true });
engine.start();
(engine as any).turnPhase = 'ACTIONS_ALLOWED';
let submitted: any;
await act(() => root.render(<TradeModal currentPlayer={engine.getCurrentPlayer()} players={engine.getAllPlayers()} tiles={engine.getAllTileRuntimes()} engine={engine} activeTrade={null} onClose={() => {}} onProposeTrade={(data) => { submitted = data; }} onAcceptTrade={() => {}} onRejectTrade={() => {}} onCounterTrade={() => {}} onCancelTrade={() => {}} />));
const input = container.querySelector('input[type="number"]') as HTMLInputElement;
assert.equal(input.max, '800');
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
  assert.equal(container.querySelectorAll('.operation-managed button[aria-label^="P2"][aria-label$="托管"]').length, 0, 'AI players do not expose an automation toggle');
  assert.ok(container.querySelector('[data-testid="dice-center"]')!.contains(diceButton()));
  assert.ok(container.querySelector('.dice-panel [aria-label="P1投降"]'));
  assert.equal(container.querySelector('.player-card [aria-label$="投降"]'), null);


  assert.equal(mortgageActions(), null);
  const rollDiceBtn = diceButton();

  // 验证本地模式暂停与继续游戏功能
  const pauseBtn = container.querySelector<HTMLButtonElement>('[aria-label="暂停游戏"]')!;
  assert.ok(pauseBtn, 'Pause button is visible in header');
  await act(() => pauseBtn.click());
  assert.ok(container.querySelector('[role="dialog"][aria-label="游戏已暂停"]'), 'Pause modal opens');
  assert.ok(rollDiceBtn.disabled, 'Roll dice is disabled while paused');
  await act(() => button('继续游戏').click());
  assert.equal(container.querySelector('[role="dialog"][aria-label="游戏已暂停"]'), null, 'Pause modal closed on resume');

  const canvas = container.querySelector('[data-testid="board-canvas"]') as HTMLCanvasElement;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: FIXED_BOARD_SIZE.width, height: FIXED_BOARD_SIZE.height }) as DOMRect;
  for (const id of [7, 2]) {
    const tile = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height)[id];
    await act(() => canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: tile.centerX, clientY: tile.centerY })));
    const dialog = container.querySelector('[role="dialog"]')!;
    assert.match(dialog.textContent!, /停在这里时抽一张/);
    assert.equal(dialog.querySelectorAll('li').length, 0);
    assert.doesNotMatch(dialog.textContent!, /返回棋盘/);
    assert.equal(dialog.querySelector('.deed-header button'), null);
    await act(() => dialog.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  }
  const iconPlayer = { ...captured.getCurrentPlayer(), id: 'p1', teamId: 'A', isAI: false, getOutOfJailCards: 2 };
  await act(() => root.render(<PlayerCard player={iconPlayer} isCurrentTurn tiles={captured.getAllTileRuntimes()} engine={captured} isManaged/>));
  assert.ok(container.querySelector('[data-player-id][data-current="true"] .player-avatar'));
  assert.equal(container.querySelector('[aria-label="托管中"]')!.textContent, '🤖');
  assert.equal(container.querySelector('.jail-card-count')!.textContent, '2');
  assert.equal(container.querySelector('button[aria-label$="托管"]'), null);
  let tradeTarget: string | undefined;
  await act(() => root.render(<PlayerCard compact player={iconPlayer} isCurrentTurn={false} tiles={captured.getAllTileRuntimes()} engine={captured} onInitiateTrade={id => { tradeTarget = id; }}/>));
  assert.equal(container.querySelector('.player-type-label'), null);
  assert.equal(container.querySelector('.player-team-label')!.textContent!.trim(), 'A 队');
  assert.equal(container.querySelector('.player-position'), null);
  assert.equal(container.querySelector('.jail-card-count')!.textContent, '2');
  assert.match(container.querySelector('.player-assets')!.textContent!, /\d+\/\d+/);
  await act(() => container.querySelector<HTMLButtonElement>('.mobile-player-summary')!.click());
  assert.equal(document.querySelector('[role="dialog"]'), null, 'Clicking the mobile player card does not open a dialog');
  await act(() => document.querySelector<HTMLButtonElement>('.mobile-player-summary button[title$="发起交易"]')!.click());
  assert.equal(tradeTarget, iconPlayer.id);
  await act(() => root.render(<label><input type="checkbox" defaultChecked/><HouseRuleHelp rule="mandatoryAuction"/></label>));
  await act(() => container.querySelector<HTMLButtonElement>('.house-rule-help')!.click());
  assert.ok(document.querySelector('.house-rule-panel')?.textContent?.includes('最高有效出价者'));
  assert.equal(container.querySelector('input')!.checked, true, 'Opening rules must not toggle the house rule');
  await act(() => document.querySelector<HTMLElement>('.house-rule-panel p')!.click());
  assert.ok(document.querySelector('.house-rule-panel'));
  await act(() => document.querySelector<HTMLElement>('.house-rule-backdrop')!.click());
  assert.equal(document.querySelector('.house-rule-panel'), null);
  assert.equal(container.querySelector('input')!.checked, true, 'Dismissing rules must not toggle the house rule');
  await act(() => container.querySelector<HTMLButtonElement>('.house-rule-help')!.click());
  await act(() => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelector('.house-rule-panel'), null);
  await act(() => root.render(<App />));

  await act(() => button('开局设置').click());
  assert.doesNotMatch(container.textContent!, /停车场奖池|免费停车奖池/);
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
  assert.equal(container.querySelector('[data-testid="action-popup"]')?.textContent?.trim(), '【P1】马尔代夫建筑+1');
  await act(() => {
    (captured as any).startedAt = Date.now() - 75_000;
    captured.getPlayer('p2')!.isBankrupt = true;
    captured.getPlayer('p4')!.isBankrupt = true;
    (captured as any).checkGameOverConditions();
  });
  await act(()=>new Promise(resolve=>setTimeout(resolve,2100)));
  assert.match(container.textContent!, /A 队获胜/);
  const duration = container.querySelector('time[data-testid="game-result-duration"]')!;
  assert.equal(duration.textContent, '01:15');
  assert.equal(duration.getAttribute('datetime'), 'PT75S');
  const finishedEngine=captured;
  await act(()=>button('开启新一轮世界之旅').click());
  assert.ok(!container.textContent!.includes('开启新一轮世界之旅'),'Result modal closes before setup opens');
  assert.ok(button('开启新对局'));
  await act(()=>button('开启新对局').click());
  assert.notEqual(captured,finishedEngine);assert.equal(captured.isGameOver(),false);
  assert.ok(!container.textContent!.includes('开启新一轮世界之旅'),'New game does not retain the result modal');
} finally {
  MonopolyEngine.prototype.start = originalStart;
}

// Rectangular geometry: equal row widths, square corners, continuous hit rectangles.
const rects = computeBoardLayout(1500, 900);
const fixedRects = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height);
for(const rect of fixedRects){
  for(let count=1;count<=4;count++){
    const points=Array.from({length:count},(_,slot)=>getTokenPlacement(rect,slot,count));
    assert.equal(new Set(points.map(p=>`${p.x},${p.y}`)).size,count,'Same-tile tokens occupy distinct positions');
    if (count === 2) {
      assert.ok(points.every(point => point.scale === 1), 'Both tokens retain their original size');
      assert.ok(Math.abs(points[0].x - points[1].x) >= 53, 'Full-size tokens are spaced across the tile');
    }
    for(const p of points){
      assert.ok(p.x-p.width/2>=rect.x && p.x+p.width/2<=rect.x+rect.width,'Token stays inside its tile horizontally');
      assert.ok(p.y-p.height>=rect.y && p.y+10<=rect.y+rect.height,'Sprite and player badge stay inside the tile');
    }
  }
}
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
