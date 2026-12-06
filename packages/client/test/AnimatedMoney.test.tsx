import assert from 'node:assert/strict';
import { mock } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatedMoney } from '../src/components/AnimatedMoney.js';

// Exercise animation frames and fractional engine balances through the same display formatter.
const host = document.createElement('div');
const root = createRoot(host);
const originalRaf = globalThis.requestAnimationFrame;
const originalCancel = globalThis.cancelAnimationFrame;
let time = 0, nextId = 0;
const frames = new Map<number, FrameRequestCallback>();
const clock = mock.method(performance, 'now', () => time);
globalThis.requestAnimationFrame = callback => { frames.set(++nextId, callback); return nextId; };
globalThis.cancelAnimationFrame = id => { frames.delete(id); };
const amount = () => host.querySelector('.money-counter')!.firstChild!.textContent!;
const render = async (dollars: number, showDelta = true) => act(() => root.render(<AnimatedMoney value={Math.round(dollars * 10000)} showDelta={showDelta}/>));
const advance = async (ms: number) => {
  time += ms;
  const pending = [...frames.values()]; frames.clear();
  await act(() => pending.forEach(callback => callback(time)));
};
try {
  await render(800);
  for (const target of [400, 1500, -100, 0]) {
    await render(target);
    for (let frame = 0; frame < 28; frame++) {
      await advance(16);
      assert.match(amount(), /^\$-?\d+$/, 'Integer balances never flash artificial decimal digits');
    }
    assert.equal(amount(), `$${target}`);
  }
  await render(800); await advance(100);
  const interrupted = amount();
  await render(400); await advance(0);
  assert.equal(amount(), interrupted, 'Rapid updates resume at the visible balance');
  await advance(420); assert.equal(amount(), '$400');
  await render(96.25); await advance(420);
  assert.equal(amount(), '$96', 'Redemption balances are rounded for display');
  assert.equal(host.querySelector('.money-delta')!.textContent, '−$304');
  await render(-96.5); await advance(420); assert.equal(amount(), '$-97');
  await render(200); await advance(420); assert.equal(amount(), '$200');
  await render(215, false); await advance(420);
  assert.equal(amount(), '$215');
  assert.equal(host.querySelector('.money-delta'), null, 'Net assets update without showing a delta');
  await render(800);
  await act(() => root.unmount());
  assert.equal(frames.size, 0, 'Unmount cancels the queued animation frame');
} finally {
  await act(() => root.unmount());
  clock.mock.restore();
  globalThis.requestAnimationFrame = originalRaf;
  globalThis.cancelAnimationFrame = originalCancel;
}
console.log('✅ Animated money: integer display for balances and deltas, including fractional and interrupted updates');
