import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { startServer } from '../dist/index.js';
import { BGM_TRACKS } from '@monopoly/protocol';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const output = resolve(root, 'tmp/phase5-browser'); mkdirSync(output, { recursive: true });
const app = await startServer({ port: 0, host: '127.0.0.1', db: ':memory:' });
const browserPath = process.env.BROWSER_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = spawn(browserPath, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--remote-debugging-port=9348', `--user-data-dir=${resolve(output, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let socket;
const errors = [], pages = [], targets = new Map(), contexts = new Map();
try {
  let version;
  for (let i = 0; i < 60; i++) { try { version = await (await fetch('http://127.0.0.1:9348/json/version')).json(); if (version.webSocketDebuggerUrl) break; } catch {} await sleep(100); }
  assert(version?.webSocketDebuggerUrl, 'Headless browser did not start; set BROWSER_PATH');
  socket = new WebSocket(version.webSocketDebuggerUrl); await new Promise(r => socket.addEventListener('open', r, { once: true }));
  let next = 0; const pending = new Map();
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.id) { const p = pending.get(value.id); pending.delete(value.id); value.error ? p.reject(value.error) : p.resolve(value.result); } if (value.method === 'Runtime.exceptionThrown') errors.push(value.params.exceptionDetails.exception?.description ?? value.params.exceptionDetails.text); });
  const send = (method, params = {}, sessionId) => new Promise((resolveSend, reject) => { const id = ++next; pending.set(id, { resolve: resolveSend, reject }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
  const evaluate = async (page, expression, userGesture = false) => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture }, page); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const wait = async (page, condition) => { for (let i = 0; i < 200; i++) { if (await evaluate(page, condition)) return; await sleep(50); } throw Error('Browser wait timed out: ' + condition + '\n' + await evaluate(page, 'document.body.innerText')); };
  const click = (page, text) => evaluate(page, `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(text)})&&!b.disabled);if(!b)throw Error('Missing enabled button: '+${JSON.stringify(text)});b.click()})()`);
  const input = async (page, selector, value) => { await evaluate(page, `(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(60); };
  const snapshot = async (page, name) => { const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, page); writeFileSync(resolve(output, name + '.png'), Buffer.from(shot.data, 'base64')); };
  for (let i = 0; i < 4; i++) {
    const context = await send('Target.createBrowserContext');
    const target = await send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
    const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true }); pages.push(attached.sessionId); targets.set(attached.sessionId, target.targetId); contexts.set(attached.sessionId, context.browserContextId);
    await send('Page.enable', {}, attached.sessionId); await send('Runtime.enable', {}, attached.sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false }, attached.sessionId);
    await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, attached.sessionId);
    await wait(attached.sessionId, `document.querySelectorAll('.r-choice').length===2`);
    assert.equal(await evaluate(attached.sessionId, `!!document.querySelector('[data-testid=board-canvas]')`), false);
  }
  await snapshot(pages[0], 'home');
  await click(pages[0], '联机游戏'); await wait(pages[0], `document.querySelector('.r-prototype')?.textContent.includes('已连接')`);
  assert.equal(await evaluate(pages[0], `document.querySelectorAll('.r-choice:disabled').length`), 2);
  await click(pages[0], '创建房间'); await click(pages[0], '2v2'); await evaluate(pages[0], 'document.querySelector("form").requestSubmit()');
  await wait(pages[0], `!!document.querySelector('.r-room-id')`);
  assert.equal(await evaluate(pages[0], `document.querySelector('.r-config-summary').textContent.includes('漫步星空下')`), true);
  const code = await evaluate(pages[0], `document.querySelector('.r-room-id strong').textContent`);
  await click(pages[0], '添加电脑'); await wait(pages[0], `!![...document.querySelectorAll('button')].find(b=>b.textContent==='删除电脑')`); await click(pages[0], '删除电脑');
  await wait(pages[0], `document.querySelectorAll('.r-empty').length===3`);
  for (const page of pages.slice(1)) {
    await click(page, '联机游戏'); await wait(page, `document.querySelector('.r-prototype')?.textContent.includes('已连接')`);
    await click(page, '加入房间'); await input(page, 'input[pattern]', code); await evaluate(page, 'document.querySelector("form").requestSubmit()');
    await wait(page, `document.querySelectorAll('.r-seat').length===4`);
  }
  await wait(pages[0], `!document.querySelector('.r-empty')`);
  for (const page of pages.slice(1)) { assert.equal(await evaluate(page, `!![...document.querySelectorAll('button')].find(b=>b.textContent==='设置')`), false); await click(page, '准备'); }
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('开始游戏')&&!b.disabled)`);
  await click(pages[0], '设置');
  assert.equal(await evaluate(pages[0], `document.querySelector('[aria-label="房间BGM"]').options.length`), 8);
  await evaluate(pages[0], `(()=>{const e=document.querySelector('[aria-label="房间BGM"]');e.value='coconut';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await evaluate(pages[0], `(()=>{const e=[...document.querySelectorAll('select')].find(e=>[...e.options].some(o=>o.value==='60'));e.value='60';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await snapshot(pages[0], 'room-bgm-settings');
  await click(pages[0], '保存设置'); await wait(pages[0], `document.querySelector('.r-config-summary')?.textContent.includes('60 秒')`);
  for (const page of pages.slice(1)) {
    await wait(page, `document.querySelector('.r-config-summary').textContent.includes('椰林风情画') && [...document.querySelectorAll('button')].some(b=>b.textContent==='取消准备')`);
    assert.equal(await evaluate(page, `!!document.querySelector('[aria-label="房间BGM"]')`), false);
  }
  await click(pages[1], '修改昵称'); await input(pages[1], '.r-nickform input', '海风'); await click(pages[1], '保存昵称');
  await wait(pages[0], `document.querySelector('.r-table')?.textContent.includes('海风')`);
  await click(pages[1], '换位'); await evaluate(pages[1], `document.querySelector('[data-testid="room-seat-0"] button').click()`);
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent==='同意换位')`); await click(pages[0], '同意换位');
  await wait(pages[1], `[...document.querySelectorAll('button')].some(b=>b.textContent==='准备')`); await click(pages[1], '准备');
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('开始游戏')&&!b.disabled)`);
  await snapshot(pages[0], 'team-room'); await snapshot(pages[1], 'member-room');
  await click(pages[0], '开始游戏');
  for (const page of pages) await wait(page, `!!document.querySelector('.online-game canvas')`);
  const room = [...app.service.rooms.values()][0];
  assert.equal(room.state.team, true); assert(room.engine.getAllPlayers().every(p => !p.isAI));
  assert.equal(room.state.bgmId, 'coconut');
  for (const page of pages) assert.equal(await evaluate(page, `document.querySelector('[data-testid=bgm-audio]').getAttribute('src')`), '/bgm/coconut.mp3');
  await evaluate(pages[0], `document.querySelector('.net-game-header .bgm-controls').open=true;document.querySelector('[aria-label="播放BGM"]')?.click()`, true);
  await wait(pages[0], `!document.querySelector('audio').paused && document.querySelector('audio').duration>0`);
  room.engine.diceRoller.enqueueRoll(1, 2);
  const rollEnabled = `([...document.querySelectorAll('.dice-panel button')].find(b=>b.textContent.includes('掷骰子移动'))?.disabled===false)`;
  const eligible = [];
  for (const page of pages) if (await evaluate(page, rollEnabled)) eligible.push(page);
  assert.equal(eligible.length, 1); assert.equal(eligible[0], pages[1]);
  for (const page of pages) assert.equal(await evaluate(page, `document.body.innerText.includes('视听设置')`), false);
  await evaluate(eligible[0], `document.querySelector('[aria-label="进入全屏"]').click()`, true);
  await wait(eligible[0], `document.fullscreenElement===document.querySelector('.online-game') && getComputedStyle(document.querySelector('.net-game-header')).display==='none'`);
  await click(eligible[0], '🎲');
  await wait(eligible[0], `[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent.trim().startsWith('立即购买')&&!b.disabled)`);
  assert.equal(await evaluate(eligible[0], `document.querySelector('[role=dialog]')?.getAttribute('aria-label')`), '购买夏威夷');
  assert.equal(await evaluate(eligible[0], `document.querySelector('[role=dialog]').textContent.includes('抵押价格') && document.fullscreenElement.contains(document.querySelector('[role=dialog]'))`), true);
  for (const page of pages.filter(p => p !== eligible[0])) assert.equal(await evaluate(page, `!!document.querySelector('[role=dialog][aria-label^="购买"]')`), false);
  await snapshot(eligible[0], 'purchase-fullscreen');
  await click(eligible[0], '立即购买');
  for (const page of pages) await wait(page, `document.querySelector('[data-player-id="p2"]')?.textContent.includes('$740')`);
  assert.equal(room.engine.getTileRuntime(3).ownerId, 'p2');
  await wait(eligible[0], `!document.querySelector('[role=dialog][aria-label^="购买"]')`);
  await evaluate(eligible[0], `document.querySelector('[aria-label="退出全屏"]').click()`, true);
  await wait(eligible[0], `!document.fullscreenElement && getComputedStyle(document.querySelector('.net-game-header')).display!=='none'`);
  await wait(pages[0], `!!document.querySelector('[data-testid=dice-visual-area]')`);
  await snapshot(pages[0], 'team-game');
  await send('Page.reload', {}, pages[1]); await wait(pages[1], `document.querySelector('.net-game-header')?.textContent.includes('海风')`);
  assert.equal(room.state.members.length, 4); assert.equal(await evaluate(pages[1], `document.querySelectorAll('[aria-label="P2托管"]').length`), 1);
  assert.equal(await evaluate(pages[1], `document.querySelectorAll('[aria-label="P1托管"]').length`), 0);
  assert.equal(await evaluate(pages[1], `document.querySelector('canvas').hasAttribute('data-movement-from')`), false);
  await snapshot(pages[1], 'reconnected-game');
  assert.equal(await evaluate(pages[1], `document.querySelector('audio').getAttribute('src')`), '/bgm/coconut.mp3');
  // Leave two humans, then close the remaining two actual browser tabs.
  for (const page of pages.slice(2)) {
    await click(page, '离开游戏'); await click(page, '确认离开');
    await wait(page, `!document.querySelector('.online-game')`);
  }
  assert.equal(room.state.members.filter(m => m.kind === 'HUMAN' && m.connected).length, 2);
  // BFCache can preserve a page's JS context; pagehide must still release the live connection.
  await evaluate(pages[0], `window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))`);
  for (let i = 0; i < 40 && room.state.members.filter(m => m.connected).length !== 1; i++) await sleep(25);
  assert.equal(room.state.members.filter(m => m.connected).length, 1, 'pagehide must immediately mark the closed page offline');
  await evaluate(pages[0], `window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))`);
  for (let i = 0; i < 80 && room.state.members.filter(m => m.connected).length !== 2; i++) await sleep(25);
  assert.equal(room.state.members.filter(m => m.connected).length, 2, 'BFCache restore must reconnect the same identity');
  await send('Target.closeTarget', { targetId: targets.get(pages[0]) });
  await send('Target.closeTarget', { targetId: targets.get(pages[1]) });
  // Closing a browser process may omit pagehide; transport heartbeat is the bounded fallback.
  for (let i = 0; i < 480 && room.state.members.some(m => m.connected); i++) await sleep(25);
  assert.equal(room.state.members.some(m => m.connected), false, 'closing both remaining tabs must remove every live human');
  const frozen = room.engine.exportState(), budgets = structuredClone(room.state.budgets), versionAtClose = room.state.version;
  const clock = app.service.now; let simulated = Date.now(); app.service.now = () => simulated;
  for (let i = 0; i < 120; i++) { simulated += 1000; app.service.tick(); }
  assert.deepEqual(room.engine.exportState(), frozen, 'all humans offline: dice/cards/positions/cash/events must freeze');
  assert.deepEqual(room.state.budgets, budgets); assert.equal(room.state.version, versionAtClose);
  app.service.now = clock;
  // A suspended page may reconnect after the room expires; discard its stale game screen.
  const expiredTarget = await send('Target.createTarget', { url: 'about:blank', browserContextId: contexts.get(pages[0]) });
  const { sessionId: expiredPage } = await send('Target.attachToTarget', { targetId: expiredTarget.targetId, flatten: true });
  await send('Page.enable', {}, expiredPage); await send('Runtime.enable', {}, expiredPage);
  await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, expiredPage);
  await wait(expiredPage, `!!document.querySelector('.online-game')`);
  await evaluate(expiredPage, `window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))`);
  for (let i = 0; i < 80 && room.state.members.some(m => m.connected); i++) await sleep(25);
  assert.equal(room.state.members.some(m => m.connected), false);
  app.service.now = () => room.state.emptySince + 600_000;
  app.service.tick(); assert.equal(room.state.phase, 'CLOSED'); app.service.now = clock;
  await evaluate(expiredPage, `window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))`);
  await wait(expiredPage, `!document.querySelector('.online-game') && document.querySelectorAll('.r-choice').length===3 && document.body.innerText.includes('房间已关闭或席位已释放')`);
  // A separate local session uses the same fullscreen behavior without an online identity.
  const localContext = await send('Target.createBrowserContext');
  const localTarget = await send('Target.createTarget', { url: 'about:blank', browserContextId: localContext.browserContextId });
  const { sessionId: localPage } = await send('Target.attachToTarget', { targetId: localTarget.targetId, flatten: true });
  await send('Page.enable', {}, localPage); await send('Runtime.enable', {}, localPage);
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false }, localPage);
  await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, localPage);
  await wait(localPage, `document.querySelectorAll('.r-choice').length===2`); await click(localPage, '本地游戏');
  await wait(localPage, `!!document.querySelector('.game-screen [aria-label="进入全屏"]')`);
  assert.equal(await evaluate(localPage, `document.querySelector('[aria-label="本地BGM"]').value`), 'starlight');
  assert.equal(await evaluate(localPage, `document.querySelector('[aria-label="本地BGM"]').options.length`), 8);
  await evaluate(localPage, `document.querySelector('header .bgm-controls').open=true;document.querySelector('[aria-label="播放BGM"]')?.click()`, true);
  for (const track of BGM_TRACKS) {
    await evaluate(localPage, `(()=>{const e=document.querySelector('header [aria-label="本地BGM"]');e.value=${JSON.stringify(track.id)};e.dispatchEvent(new Event('change',{bubbles:true}));})()`, true);
    await wait(localPage, `document.querySelector('audio').getAttribute('src')===${JSON.stringify(track.src)} && !document.querySelector('audio').paused && document.querySelector('audio').duration>0 && document.querySelector('audio').readyState>=2`);
    assert.equal(await evaluate(localPage, `document.querySelector('audio').error`), null);
  }
  assert.equal(await evaluate(localPage, `document.querySelectorAll('audio').length`), 1);
  await snapshot(localPage, 'local-bgm');
  assert.equal(await evaluate(localPage, `document.body.innerText.includes('视听设置')`), false);
  await evaluate(localPage, `document.querySelector('[aria-label="进入全屏"]').click()`, true);
  await wait(localPage, `!!document.fullscreenElement && getComputedStyle(document.querySelector('.game-screen > header')).display==='none'`);
  await evaluate(localPage, `document.querySelector('.fullscreen-exit-zone .bgm-controls').open=true;const e=document.querySelector('.fullscreen-exit-zone [aria-label="本地BGM"]');e.value='starlight';e.dispatchEvent(new Event('change',{bubbles:true}));`, true);
  await wait(localPage, `document.querySelector('audio').getAttribute('src')==='/bgm/starlight.mp3' && !document.querySelector('audio').paused`);
  await snapshot(localPage, 'local-fullscreen');
  await evaluate(localPage, `document.querySelector('[aria-label="退出全屏"]').click()`, true);
  await wait(localPage, `!document.fullscreenElement && getComputedStyle(document.querySelector('.game-screen > header')).display!=='none'`);
  assert.deepEqual(errors, []);
  const report = { clients: 4, browsers: 'isolated browser contexts plus one local session', checks: ['entry menu', 'disabled matching', 'AI add/remove', 'random join', 'readiness', 'settings preserve readiness', 'nickname', '2v2 consent swap', 'only responsible player can roll', 'authoritative purchase synchronized', 'refresh returns same player without replay', 'only own takeover switch', 'original purchase dialog only for responsible player', 'online fullscreen purchase and exit restore toolbar', 'local fullscreen and exit restore toolbar', 'no presentation settings', 'pagehide disconnect and BFCache identity restore', 'closing last two actual tabs freezes complete game and clocks for two simulated minutes', 'expired room reconnect clears stale game screen and returns to lobby', 'room BGM selection/default/reconnect synchronization', 'all eight MP3 tracks decode and play', 'local BGM switches during fullscreen'], runtimeErrors: errors };
  writeFileSync(resolve(output, 'checks.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error('Browser errors:', errors); throw error;
} finally { socket?.close(); browser.kill(); await app.close(); }
