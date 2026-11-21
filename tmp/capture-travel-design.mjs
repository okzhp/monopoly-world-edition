import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const out = path.resolve('tmp/travel-design');
await mkdir(out, { recursive: true });
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader',
  '--remote-debugging-port=9337', `--user-data-dir=${path.join(os.tmpdir(), 'codex-travel-design-edge')}`, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
try {
  let pages;
  for (let i = 0; i < 60; i++) {
    try { pages = await (await fetch('http://127.0.0.1:9337/json/list')).json(); if (pages.some(p => p.type === 'page')) break; } catch {}
    await sleep(150);
  }
  const target = pages.find(p => p.type === 'page');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  let id = 0; const pending = new Map(); const errors = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) { const handler = pending.get(message.id); pending.delete(message.id); if (message.error) handler.reject(message.error); else handler.resolve(message.result); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++id; pending.set(next, { resolve, reject }); socket.send(JSON.stringify({ id: next, method, params }));
  });
  const evaluate = async expression => {
    const value = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (value.exceptionDetails) throw new Error(JSON.stringify(value.exceptionDetails));
    return value.result.value;
  };
  const click = text => evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
  const capture = async (file, selector) => {
    const clip = selector ? await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+scrollX-10,y:r.y+scrollY-10,width:r.width+20,height:r.height+40,scale:1}})()`) : undefined;
    const full = clip ?? { x: 0, y: 0, width: 1440, height: await evaluate('document.documentElement.scrollHeight'), scale: 1 };
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: full });
    await writeFile(path.join(out, file), Buffer.from(shot.data, 'base64'));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1120, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:5174/?view=design-preview' });
  for (let i = 0; i < 60; i++) { if (await evaluate(`!!document.querySelector('.review-center')`)) break; await sleep(200); }
  await sleep(1200);
  const metrics = await evaluate(`(()=>{const r=s=>{const x=document.querySelector(s).getBoundingClientRect();return {width:x.width,height:x.height,x:x.x,y:x.y}};return {center:r('.review-center'),panels:[...document.querySelectorAll('.board-hub-grid>div')].map(x=>({width:x.getBoundingClientRect().width,height:x.getBoundingClientRect().height})),dice:[...document.querySelectorAll('[data-testid=dice-cube]')].map(x=>x.getBoundingClientRect().width),font:document.fonts.check('16px "Microsoft YaHei"'),pageHeight:document.documentElement.scrollHeight}})()`);
  for (const panel of metrics.panels) { assert.equal(panel.width, 280); assert.ok(Math.abs(panel.height - 306.667) < .02); }
  assert.deepEqual(metrics.dice, [96, 96]);
  await capture('center-two.png', '.review-center'); await capture('board-strip.png', '.review-strip');
  await capture('overview.png');
  await click('四人'); await sleep(250);
  assert.equal(await evaluate(`document.querySelectorAll('[data-player-id]').length`), 4);
  await capture('center-four.png', '.review-center');
  await click('2v2'); await sleep(250);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.review-team')].map(e=>e.textContent)`), ['A 队', 'B 队']);
  await capture('center-team.png', '.review-center');
  await click('负债'); await sleep(1200);
  assert.match(await evaluate(`document.querySelector('[data-player-id=p1]').textContent`), /\$-100/);
  await capture('center-debt.png', '.review-center');
  await click('暂停'); await sleep(100);
  assert.equal(await evaluate(`!!document.querySelector('.review-paused')`), true);
  await capture('center-paused.png', '.review-center');
  await evaluate(`document.querySelector('.review-paused button').click()`);
  await click('双人'); await sleep(100);
  const widths = [];
  for (const width of [1280, 1440, 1920]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width === 1920 ? 1080 : 900, deviceScaleFactor: 1, mobile: false });
    const result = await evaluate(`({viewport:innerWidth,panel:document.querySelector('.dice-panel').getBoundingClientRect().width,strip:document.querySelector('.review-strip').getBoundingClientRect().width,scroll:document.querySelectorAll('.review-scroll')[1].scrollWidth})`);
    assert.equal(result.panel, 280); assert.ok(Math.abs(result.strip - 1293.125) < .02); widths.push(result);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1120, deviceScaleFactor: 1, mobile: false });
  await click('可操作');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await evaluate(`document.querySelector('button[aria-label="查看迪拜"]').focus()`);
  const focus = await evaluate(`getComputedStyle(document.activeElement).outlineWidth`); assert.equal(focus, '2px');
  assert.deepEqual(errors, []);
  await send('Page.navigate', { url: 'http://127.0.0.1:5174/' });
  for (let i = 0; i < 50; i++) { if (await evaluate(`!!document.querySelector('[data-testid=board-canvas]')`)) break; await sleep(150); }
  await sleep(600);
  assert.equal(await evaluate(`!!document.querySelector('.travel-review')`), false);
  assert.equal(await evaluate(`document.querySelector('[data-testid=board-canvas]').style.width`), '1293.12px');
  await capture('current-game.png');
  const checks = { metrics, desktopViewports: widths, keyboardFocus: focus, runtimeErrors: errors, states: ['two', 'four', 'team', 'debt', 'paused'], note: 'Review-only visual fixtures; production event/clock behavior is covered by npm test.' };
  await writeFile(path.join(out, 'checks.json'), JSON.stringify(checks, null, 2));
  console.log(JSON.stringify(checks, null, 2));
  await send('Browser.close').catch(() => {});
} finally { socket?.close(); if (!edge.killed) edge.kill(); }
