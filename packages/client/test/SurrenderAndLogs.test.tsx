import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MonopolyEngine, type GameEvent } from '@monopoly/core';
import { EventLog } from '../src/components/EventLog.js';
import { SurrenderButton } from '../src/components/SurrenderButton.js';
import { BoardCenterInfo } from '../src/components/BoardCenterInfo.js';

const host = document.createElement('div'); host.className = 'game-screen'; document.body.append(host);
let root = createRoot(host);
const engine = new MonopolyEngine([{ id: 'p1', name: '一' }, { id: 'p2', name: '二' }]); engine.start();
for (const embedded of [false, true]) {
  let events: GameEvent[] = [...engine.getEventHistory()];
  const render = async (visible = true) => act(() => root.render(<EventLog embedded={embedded} visible={visible} events={events} players={engine.getAllPlayers()} onClose={() => {}}/>));
  await render();
  const scroller = host.querySelector('[data-testid="event-log"]')!.lastElementChild as HTMLDivElement;
  let height = 1000;
  Object.defineProperties(scroller, { scrollHeight: { get: () => height }, clientHeight: { value: 200 } });
  const append = () => { height += 100; events = [...events, { seq: events.length + 1, timestamp: Date.now(), type: 'TURN_START', message: '新日志' }]; };
  append(); await render(); assert.equal(scroller.scrollTop, height, 'A reader at the latest entry follows new logs');
  scroller.scrollTop = 150;
  await act(() => scroller.dispatchEvent(new Event('scroll', { bubbles: true })));
  append(); await render(); assert.equal(scroller.scrollTop, 150, 'New logs do not interrupt a reader inspecting history');
  await render(false); append(); await render(true);
  assert.equal(scroller.scrollTop, 150, 'Hiding and reopening an embedded log preserves the reader position');
  scroller.scrollTop = height - 200;
  await act(() => scroller.dispatchEvent(new Event('scroll', { bubbles: true })));
  append(); await render(); assert.equal(scroller.scrollTop, height, 'Returning to the bottom resumes following');
  await act(() => root.unmount()); root = createRoot(host);
}

let surrendered = 0;
const renderCard = async (disabled = false) => act(() => root.render(
  <SurrenderButton playerLabel="一" disabled={disabled} onConfirm={() => { surrendered++; }}/>
));
await renderCard();
await act(() => host.querySelector<HTMLButtonElement>('[aria-label="一投降"]')!.click());
assert.equal(surrendered, 0, 'Opening surrender confirmation never eliminates a player');
const dialogButton = (text: string) => [...host.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(b => b.textContent === text)!;
await act(() => dialogButton('继续游戏').click()); assert.equal(surrendered, 0);
await act(() => host.querySelector<HTMLButtonElement>('[aria-label="一投降"]')!.click());
await renderCard(true); assert.equal(host.querySelector('[aria-label="投降确认"]'), null, 'Expired permissions close an open confirmation');
await renderCard();
await act(() => host.querySelector<HTMLButtonElement>('[aria-label="一投降"]')!.click());
await act(() => dialogButton('确认投降').click()); assert.equal(surrendered, 1);
for (const mobile of [false, true]) {
  await act(() => root.render(<BoardCenterInfo roomCode="123456" round={5} isMobile={mobile} startedAt={1_000} endedAt={3_662_000}/>));
  assert.match(host.textContent!, /123456/); assert.match(host.textContent!, /第 5 轮/); assert.match(host.textContent!, /61:01/);
  assert.doesNotMatch(host.textContent!, /游戏计时|库存|\/32|\/12/);
}
await act(() => root.unmount()); host.remove();
console.log('✅ Surrender confirmation/permission expiry, desktop/mobile log reading position, unlimited stock display');
