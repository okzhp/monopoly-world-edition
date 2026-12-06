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
  for (let i = 0; i < 60 && !version?.webSocketDebuggerUrl; i++) {
    for (const address of ['127.0.0.1', '[::1]']) {
      try {
        version = await (await fetch(`http://${address}:9348/json/version`)).json();
        if (version.webSocketDebuggerUrl) break;
      } catch {}
    }
    if (!version?.webSocketDebuggerUrl) await sleep(100);
  }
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
    await send('Emulation.setDeviceMetricsOverride', { width: 1760, height: 1200, deviceScaleFactor: 1, mobile: false }, attached.sessionId);
    await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, attached.sessionId);
    await wait(attached.sessionId, `document.querySelectorAll('.r-choice').length===2`);
    assert.equal(await evaluate(attached.sessionId, `!!document.querySelector('[data-testid=board-canvas]')`), false);
  }
  await snapshot(pages[0], 'home');
  await click(pages[0], '联机游戏'); await wait(pages[0], `document.querySelector('.r-prototype')?.textContent.includes('已连接')`);
  assert.equal(await evaluate(pages[0], `document.querySelectorAll('.r-choice:disabled').length`), 2);
  await click(pages[0], '创建房间'); await click(pages[0], '2v2'); await evaluate(pages[0], 'document.querySelector("form").requestSubmit()');
  await wait(pages[0], `!!document.querySelector('.r-room-id')`);
  assert.equal(await evaluate(pages[0], `document.querySelector('.bgm-popover').textContent.includes('漫步星空下') && !document.querySelector('.r-config-summary').textContent.includes('BGM')`), true);
  const code = await evaluate(pages[0], `document.querySelector('.r-room-id strong').textContent`);
  await click(pages[0], '邀请好友');
  const inviteUrl = await evaluate(pages[0], `document.querySelector('[aria-label="邀请链接"]').value`);
  assert.equal(new URL(inviteUrl).searchParams.get('room'), code);
  await evaluate(pages[0], `[...document.querySelectorAll('button')].find(b=>b.textContent==='复制邀请链接').click()`, true);
  await wait(pages[0], `document.body.innerText.includes('邀请链接已复制')`);
  await click(pages[0], '添加电脑'); await wait(pages[0], `!![...document.querySelectorAll('button')].find(b=>b.textContent==='删除电脑')`); await click(pages[0], '删除电脑');
  await wait(pages[0], `document.querySelectorAll('.r-empty').length===3`);
  for (const page of pages.slice(1)) {
    await send('Page.navigate', { url: inviteUrl }, page);
    await wait(page, `document.querySelector('.r-prototype')?.textContent.includes('已连接') && document.querySelector('input[pattern]')?.value==='${code}'`);
    await evaluate(page, 'document.querySelector("form").requestSubmit()');
    await wait(page, `document.querySelectorAll('.r-seat').length===4`);
  }
  await wait(pages[0], `!document.querySelector('.r-empty')`);
  const randomNames = await evaluate(pages[0], `[...document.querySelectorAll('.r-playername')].map(e=>e.textContent)`);
  assert.equal(new Set(randomNames).size, 4);
  assert.ok(randomNames.every(name => /^\p{Script=Han}{2}的\p{Script=Han}{1,2}$/u.test(name)));

  for (const page of pages.slice(1)) { assert.equal(await evaluate(page, `!![...document.querySelectorAll('button')].find(b=>b.textContent==='设置')`), false); await click(page, '准备'); }
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('开始游戏')&&!b.disabled)`);
  await evaluate(pages[0], 'document.querySelector(".bgm-controls summary").click()');
  assert.equal(await evaluate(pages[0], 'document.querySelector(".bgm-controls [aria-label=房间BGM]").options.length'), 8);
  assert.equal(await evaluate(pages[0], `document.querySelector('.r-config-summary').textContent.includes('免费停车奖池')`), false);
  await click(pages[0], '设置');
  assert.equal(await evaluate(pages[0], `document.querySelectorAll('.house-rule-help').length`), 4);
  assert.equal(await evaluate(pages[0], `document.querySelector('.r-side form').textContent.includes('免费停车奖池')`), false);
  assert.equal(await evaluate(pages[0], `(()=>{const b=document.querySelector('.house-rule-help'),c=b.closest('label').querySelector('input');const before=c.checked;b.click();return c.checked===before})()`), true, 'Rule help must not toggle the checkbox');
  await wait(pages[0], `!!document.querySelector('.house-rule-panel')`);
  await evaluate(pages[0], `document.querySelector('.house-rule-panel p').click()`);
  assert.equal(await evaluate(pages[0], `!!document.querySelector('.house-rule-panel')`), true);
  await snapshot(pages[0], 'house-rule-details');
  await evaluate(pages[0], `document.querySelector('.house-rule-backdrop').click()`);
  await wait(pages[0], `!document.querySelector('.house-rule-panel')`);
  await evaluate(pages[0], `[...document.querySelectorAll('.r-switchline')].find(l=>l.textContent.includes('精准起点双倍薪资')).querySelector('input').click()`);
  assert.equal(await evaluate(pages[0], `document.querySelector('[aria-label="房间BGM"]').options.length`), 8);
  await evaluate(pages[0], `(()=>{const e=document.querySelector('[aria-label="房间BGM"]');e.value='coconut';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await wait(pages[0], `document.querySelector('[data-testid=bgm-audio]').getAttribute('src')==='/bgm/coconut.mp3'`);
  assert.equal(await evaluate(pages[0], `!!document.querySelector('.r-side form')`), true, 'Changing BGM preserves the settings draft');
  assert.equal(await evaluate(pages[0], `document.querySelector('[aria-label="房间思考时长"]').value`), '18');
  await input(pages[0], '[aria-label="房间思考时长"]', '60');
  await snapshot(pages[0], 'room-bgm-settings');
  await click(pages[0], '保存设置'); await wait(pages[0], `document.querySelector('.r-config-summary')?.textContent.includes('60 秒')`);
  for (const page of pages.slice(1)) {
    await wait(page, `document.querySelector('.bgm-popover').textContent.includes('椰林风情画') && [...document.querySelectorAll('button')].some(b=>b.textContent==='取消准备')`);
    assert.equal(await evaluate(page, `!!document.querySelector('[aria-label="房间BGM"]')`), false);
  }
  await click(pages[1], '修改昵称'); await input(pages[1], '.r-nickform input', '海风'); await click(pages[1], '保存昵称');
  await wait(pages[0], `document.querySelector('.r-table')?.textContent.includes('海风')`);
  assert.equal(await evaluate(pages[1], `localStorage.getItem('monopoly.roomNickname')`), '海风');
  await click(pages[1], '离开房间');
  await send('Page.navigate', { url: inviteUrl }, pages[1]);
  await wait(pages[1], `document.querySelector('.r-prototype')?.textContent.includes('已连接') && !!document.querySelector('input[pattern]')`);
  await evaluate(pages[1], 'document.querySelector("form").requestSubmit()');
  await wait(pages[1], `document.querySelector('.r-self .r-playername')?.textContent==='海风'`);

  await click(pages[1], '换位'); await evaluate(pages[1], `document.querySelector('[data-testid="room-seat-0"] button').click()`);
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent==='同意换位')`); await click(pages[0], '同意换位');
  await wait(pages[1], `[...document.querySelectorAll('button')].some(b=>b.textContent==='准备')`); await click(pages[1], '准备');
  await wait(pages[0], `[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('开始游戏')&&!b.disabled)`);
  await snapshot(pages[0], 'team-room'); await snapshot(pages[1], 'member-room');
  await click(pages[0], '开始游戏');
  for (const page of pages) await wait(page, `!!document.querySelector('.online-game canvas')`);
  const room = [...app.service.rooms.values()][0];
  for (const page of pages) await wait(page, `document.querySelector('[data-testid=game-elapsed] time')?.textContent.match(/^[0-9]{2,}:[0-9]{2}$/)`);

  assert.equal(room.state.team, true); assert(room.engine.getAllPlayers().every(p => !p.isAI));
  assert.equal(room.state.bgmId, 'coconut');
  assert.equal(room.state.config.doubleSalaryOnGo, true);
  for (const page of pages) {
    assert.equal(await evaluate(page, `document.querySelector('[data-testid=bgm-audio]').getAttribute('src')`), '/bgm/coconut.mp3');
    assert.equal(await evaluate(page, `document.querySelector('[data-player-id="p2"] [data-testid="player-nickname"]').textContent`), '海风');
    assert.equal(await evaluate(page, `!!document.querySelector('.net-parking-pool')`), false);
  }
  await evaluate(pages[0], `document.querySelector('.net-game-header .bgm-controls').open=true;document.querySelector('[aria-label="播放BGM"]')?.click()`, true);
  await wait(pages[0], `!document.querySelector('audio').paused && document.querySelector('audio').duration>0`);
  const inGameDecision = room.state.decisionSerial;
  for (const page of pages.slice(1)) assert.equal(await evaluate(page, `!!document.querySelector('.net-game-header [aria-label="房间BGM"]')`), false);
  await evaluate(pages[0], `(()=>{const select=document.querySelector('.net-game-header [aria-label="房间BGM"]');select.value='future';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  for (const page of pages) await wait(page, `document.querySelector('audio').getAttribute('src')==='/bgm/future.mp3'`);
  assert.equal(room.state.decisionSerial, inGameDecision);
  await evaluate(pages[0], `(()=>{const select=document.querySelector('.net-game-header [aria-label="房间BGM"]');select.value='coconut';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  for (const page of pages) await wait(page, `document.querySelector('audio').getAttribute('src')==='/bgm/coconut.mp3'`);
  room.engine.diceRoller.enqueueRoll(1, 2);
  const rollEnabled = `(document.querySelector('.dice-roll-target')?.disabled===false)`;
  const eligible = [];
  for (const page of pages) if (await evaluate(page, rollEnabled)) eligible.push(page);
  assert.equal(eligible.length, 1); assert.equal(eligible[0], pages[1]);
  for (const page of pages) assert.equal(await evaluate(page, `document.body.innerText.includes('视听设置')`), false);
  await evaluate(eligible[0], `document.querySelector('[aria-label="进入全屏"]').click()`, true);
  await wait(eligible[0], `document.fullscreenElement===document.querySelector('.online-game') && getComputedStyle(document.querySelector('.net-game-header')).display==='none'`);
  const diceCount = room.engine.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length;
  await evaluate(eligible[0], `(()=>{const dice=document.querySelectorAll('.dice-roll-target');dice[0].click();dice[1].click()})()`);
  await wait(eligible[0], `[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent.trim()==='购买'&&!b.disabled)`);
  assert.equal(await evaluate(eligible[0], `document.querySelector('[role=dialog]')?.getAttribute('aria-label')`), '购买夏威夷');
  assert.equal(room.engine.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, diceCount + 1, 'Dice and button clicks must submit only one roll');
  assert.equal(await evaluate(eligible[0], `getComputedStyle(document.querySelector('[role=dialog]')).backdropFilter`), 'none');
  assert.equal(await evaluate(eligible[0], `document.querySelector('[role=dialog]').textContent.includes('抵押价格') && document.fullscreenElement.contains(document.querySelector('[role=dialog]'))`), true);
  for (const page of pages.filter(p => p !== eligible[0])) assert.equal(await evaluate(page, `!!document.querySelector('[role=dialog][aria-label^="购买"]')`), false);
  await snapshot(eligible[0], 'purchase-fullscreen');
  await click(eligible[0], '购买');
  for (const page of pages) await wait(page, `document.querySelector('[data-player-id="p2"]')?.textContent.includes('740/770')`);
  assert.equal(room.engine.getTileRuntime(3).ownerId, 'p2');
  await wait(eligible[0], `!document.querySelector('[role=dialog][aria-label^="购买"]')`);
  await evaluate(eligible[0], `document.querySelector('[aria-label="退出全屏"]').click()`, true);
  await wait(eligible[0], `!document.fullscreenElement && getComputedStyle(document.querySelector('.net-game-header')).display!=='none'`);
  await wait(pages[0], `!!document.querySelector('[data-testid=dice-visual-area]')`);
  await snapshot(pages[0], 'team-game');
  assert.equal(await evaluate(eligible[0], `(()=>{
    const panel=document.querySelector('.dice-panel'), area=panel.querySelector('[data-testid="dice-visual-area"]'),
      controls=panel.querySelector('.operation-managed'), actions=panel.querySelector('.turn-action-row');
    const buttons=[...controls.children].map(e=>e.getBoundingClientRect());
    const total=[...area.querySelectorAll('span')].find(e=>e.textContent.includes('总计')&&e.textContent.includes('3')).getBoundingClientRect();
    const round=document.querySelector('[data-testid="board-center-info"]>div:first-child'), time=document.querySelector('[data-testid="game-elapsed"]');
    const actionBounds=actions.getBoundingClientRect(), actionButtons=[...actions.children].map(e=>e.getBoundingClientRect());
    return actions.firstElementChild.matches('.end-turn-button') &&
      area.scrollHeight<=area.clientHeight+1 && total.bottom<=area.getBoundingClientRect().bottom &&
      actionButtons.every(r=>Math.abs(r.width-actionButtons[0].width)<1&&Math.abs(r.height-actionBounds.height)<1) &&
      buttons.length===2 && Math.abs(buttons[0].y-buttons[1].y)<1 &&
      getComputedStyle(round).fontSize===getComputedStyle(time).fontSize &&
      Math.abs([...round.children].find(e=>e.textContent.includes('第 1 轮')).getBoundingClientRect().top-time.getBoundingClientRect().top)<1 &&
      [...document.querySelectorAll('.player-card-main')].every(card=>{
        const rows=getComputedStyle(card).gridTemplateRows.split(' ').map(parseFloat);
        return rows.length===3 && Math.max(...rows)-Math.min(...rows)<1;
      });
  })()`), true, 'Dice totals fit, player action buttons share one full-width row, and player and clock typography align');

  assert.equal(await evaluate(pages[0], `(()=>{const board=document.querySelector('[data-testid=board-canvas]').getBoundingClientRect(),hub=document.querySelector('.board-hub-grid').getBoundingClientRect(),cols=[...document.querySelector('.board-hub-grid').children];return !document.querySelector('.mobile-ui')&&Math.abs(board.width-1293.125)<1&&Math.abs(board.height-1050)<1&&Math.abs(hub.width-888)<1&&Math.abs(hub.height-306.667)<1&&cols.every(e=>Math.abs(e.getBoundingClientRect().width-280)<1&&Math.abs(e.getBoundingClientRect().height-306.667)<1)&&Math.abs(hub.y-(board.y+(1050-306.667)/2+76.667))<1})()`), true, 'Desktop board dimensions, three HUD columns and vertical offset stay unchanged');
  assert.equal(await evaluate(pages[0], `(()=>{return [...document.querySelectorAll('[data-player-id]')].every(card=>[...card.querySelectorAll('.player-assets')].every(box=>box.getBoundingClientRect().bottom<=card.getBoundingClientRect().bottom-8))})()`), true, 'Four-player cash boxes must stay inside their cards');
  assert.equal(await evaluate(pages[0], `!!document.querySelector('.color-config')`), false);
  assert.equal(await evaluate(pages[0], `document.querySelectorAll('.player-type-label,.dice-phase-label,.current-turn-label').length===0&&document.querySelectorAll('.player-card[data-current=true]').length===1`), true);

  assert.equal(await evaluate(pages[0], `(()=>{const h=document.querySelector('.net-game-header'),e=h.querySelector('.net-room-status'),r=e.getBoundingClientRect(),b=h.getBoundingClientRect(),s=getComputedStyle(e);return !h.textContent.includes(' · P')&&Math.abs((r.left+r.right)/2-(b.left+b.right)/2)<1&&parseFloat(s.fontSize)>=18&&Number(s.fontWeight)>=800})()`), true, 'Room/round are centered, larger and bold without duplicate identity');
  await send('Page.reload', {}, pages[1]); await wait(pages[1], `document.querySelector('[data-player-id="p2"] [data-testid="player-nickname"]')?.textContent==='海风'`);
  assert.equal(room.state.members.length, 4); assert.equal(await evaluate(pages[1], `document.querySelectorAll('[aria-label="海风托管"]').length`), 1);
  assert.equal(await evaluate(pages[1], `document.querySelectorAll('[aria-label="P1托管"]').length`), 0);
  assert.equal(await evaluate(pages[1], `document.querySelector('canvas').hasAttribute('data-movement-from')`), false);
  await snapshot(pages[1], 'reconnected-game');
  assert.equal(await evaluate(pages[1], `document.querySelector('audio').getAttribute('src')`), '/bgm/coconut.mp3');
  // A passive debtor uses the same map confirmation as an ordinary mortgage.
  const debtor = room.engine.getPlayer('p1'), creditor = room.engine.getPlayer('p2');
  debtor.cash = 0;
  for (const id of [1, 6]) { debtor.properties.push(id); room.engine.getTileRuntime(id).ownerId = debtor.id; }
  room.engine.getTileRuntime(6).houses = 1;
  room.engine.chargePlayerMoney(debtor, 650_000, creditor.id, 'RENT');
  room.sample(Date.now(), true); room.state.version++; app.service.publish(room);
  await wait(pages[0], `document.querySelector('[data-testid=debt-actions]')?.textContent.includes('剩余欠款 $65') && document.querySelector('[data-testid=debt-actions] p') !== null`);
  assert.equal(await evaluate(pages[0], `!document.querySelector('[data-testid=debt-actions] select,[data-testid=mortgage-action]') && !document.querySelector('[data-testid=debt-actions]').textContent.includes('拆卖')`), true);
  const clickMortgageTile = (id, page = pages[0]) => evaluate(page, `(()=>{const c=document.querySelector('[data-testid=board-canvas]'),r=c.getBoundingClientRect(),w=1293.125,h=1050,k=145,col=(w-2*k)/9;c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+(w-k-(${id}-.5)*col)*r.width/w,clientY:r.top+(h-k/2)*r.height/h}));})()`);
  await clickMortgageTile(3, pages[1]);
  await wait(pages[1], `document.querySelector('[data-testid="deed-ownership"]')?.textContent.includes('【海风】所有')`);
  await evaluate(pages[1], `window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
  await clickMortgageTile(1);
  await wait(pages[0], `!!document.querySelector('[aria-label="抵押地产确认"]')`);
  assert.equal(room.engine.getTileRuntime(1).isMortgaged, false);
  for (const page of pages.slice(1)) assert.equal(await evaluate(page, `!!document.querySelector('[aria-label="抵押地产确认"]')`), false);
  await snapshot(pages[0], 'debt-mortgage-confirm');
  await click(pages[0], '确认');
  await wait(pages[0], `document.querySelector('[data-testid=debt-actions]')?.textContent.includes('剩余欠款 $35') && document.querySelector('[data-testid=debt-actions] p') !== null`);
  assert.equal(room.engine.getDebtState().debtorId, debtor.id);
  const creditorCash = creditor.cash;
  await clickMortgageTile(6);
  await wait(pages[0], `!!document.querySelector('[aria-label="抵押地产确认"]')`);
  await click(pages[0], '确认');
  await wait(pages[0], `!!document.querySelector('[data-testid=rent-transfer][data-from=p1][data-to=p2]')`);
  assert.equal(await evaluate(pages[0], `(()=>{
    const coin=document.querySelector('[data-testid=rent-transfer]'), style=getComputedStyle(coin);
    const flight=coin.getAnimations()[0], originalTime=flight.currentTime; flight.pause();
    const at=ms=>{flight.currentTime=ms;const t=new DOMMatrix(getComputedStyle(coin).transform);return [t.m41,t.m42]};
    const start=at(0), half=at(275), end=at(550); flight.currentTime=originalTime; flight.play();
    return style.animationDuration==='0.55s'&&style.animationTimingFunction==='linear'&&style.width==='36px'&&
      half.every((v,i)=>Math.abs(v-(start[i]+end[i])/2)<1);
  })()`), true, 'Payment follows a straight, slow and uniform flight');
  await wait(pages[0], `!document.querySelector('[data-testid=debt-actions]')`);
  assert.equal(room.engine.getDebtState(), null);
  assert.equal(debtor.cash, 400_000); assert.equal(creditor.cash, creditorCash + 650_000);
  assert.equal(await evaluate(pages[0], `document.body.innerText.includes('偿还债务')`), false);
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
  await wait(expiredPage, `!!document.querySelector('.online-game') && document.readyState==='complete'`);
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1760, height: 1200, deviceScaleFactor: 1, mobile: false }, localPage);
  await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, localPage);
  await wait(localPage, `document.querySelectorAll('.r-choice').length===2`); await click(localPage, '本地游戏');
  await wait(localPage, `!!document.querySelector('.game-screen [aria-label="进入全屏"]')`);
  assert.equal(await evaluate(localPage, `getComputedStyle(document.body).backgroundColor`), 'rgb(32, 60, 51)');
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.game-screen')).backgroundColor`), 'rgb(32, 60, 51)');
  assert.deepEqual(await evaluate(localPage, `(()=>{const c=document.querySelector('[data-testid="board-canvas"]'),r=c.width/1293.125;return [...c.getContext('2d').getImageData(Math.round(650*r),Math.round(300*r),1,1).data].slice(0,3)})()`), [231, 231, 231]);
  assert.equal(await evaluate(localPage, `performance.getEntriesByType('resource').some(r=>r.name.includes('board-enamel-reference'))`), false, 'Native tile art does not load the old framed image');
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.board-surface')).backgroundColor`), 'rgb(231, 231, 231)');
  assert.equal(await evaluate(localPage, `document.querySelectorAll('.color-config,.color-workbench').length`), 0);
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.dice-panel')).backgroundColor`), 'rgb(200, 200, 200)');
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.player-assets')).backgroundColor`), 'rgb(167, 173, 170)');
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.board-surface')).boxShadow.includes('rgb(21, 37, 35)')`), false, 'The dark solid bottom ledge is removed');
  assert.equal(await evaluate(localPage, `document.querySelector('header').innerText.includes('停车奖池')`), false);
  assert.equal(await evaluate(localPage, `document.querySelector('header').innerText.includes('详细日志') && !/1x|2.5x|音效|动态日志/.test(document.querySelector('header').innerText)`), true);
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
  for (const tile of [7, 2]) {
    await evaluate(localPage, `(()=>{const c=document.querySelector('[data-testid="board-canvas"]'),r=c.getBoundingClientRect(),w=1293.125,h=1050,corner=145,col=(w-2*corner)/9;c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+(w-corner-(${tile}-.5)*col)*r.width/w,clientY:r.top+(h-corner/2)*r.height/h}));})()`);
    await wait(localPage, `document.querySelector('[role="dialog"]')?.textContent.includes('停在这里时抽一张')`);
    assert.equal(await evaluate(localPage, `document.querySelectorAll('[role="dialog"] li').length`), 0);
    await evaluate(localPage, `document.querySelector('.deed-overlay').click()`);
  }
  await evaluate(localPage, `(()=>{const key='monopoly-color-preview-v1',colors=JSON.parse(localStorage.getItem(key));Object.assign(colors,{background:'#203c33',board:'#e7e7e7',panel:'#c8c8c8',assets:'#a7adaa'});localStorage.setItem(key,JSON.stringify(colors))})()`);
  await send('Page.reload', {}, localPage);
  await wait(localPage, `document.querySelectorAll('.r-choice').length===2`);
  assert.equal(await evaluate(localPage, `getComputedStyle(document.body).backgroundColor`), 'rgb(32, 60, 51)', 'Removing the editor preserves saved colors');
  await click(localPage, '本地游戏'); await wait(localPage, `!!document.querySelector('.dice-panel')`);
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.dice-panel')).backgroundColor`), 'rgb(200, 200, 200)');
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.player-assets')).backgroundColor`), 'rgb(167, 173, 170)');
  assert.equal(await evaluate(localPage, `!!document.querySelector('.color-config')`), false);
  assert.equal(await evaluate(localPage, `!!document.querySelector('.dice-panel .operation-managed')&&document.querySelectorAll('.player-card .operation-managed').length===0`), true);
  await evaluate(localPage, `document.querySelector('[aria-label="P1托管"]').click()`);
  await wait(localPage, `document.querySelector('[aria-label="P1取消托管"]')?.textContent==='取消托管'`);
  assert.equal(await evaluate(localPage, `document.querySelector('[aria-label="托管中"]').textContent.includes('托管')`), false);
  assert.equal(await evaluate(localPage, `getComputedStyle(document.querySelector('.dice-roll-target')).boxShadow`), 'none');
  assert.ok(await evaluate(localPage, `document.querySelector('.model-dice').getBoundingClientRect().width>96`));
  await snapshot(localPage, 'hud-saved-colors');
  await evaluate(localPage, `document.querySelector('[aria-label="P1取消托管"]').click()`);
  await wait(localPage, `!!document.querySelector('[aria-label="P1托管"]')`);
  assert.equal(await evaluate(localPage, `['库存','/32','/12'].some(text=>document.querySelector('[data-testid="board-center-info"]').textContent.includes(text))`), false);
  await wait(localPage, `!!document.querySelector('[aria-label="P1投降"]:not(:disabled)')`);
  await evaluate(localPage, `document.querySelector('[aria-label="P1投降"]').click()`);
  await wait(localPage, `!!document.querySelector('[aria-label="投降确认"]')`);
  await snapshot(localPage, 'surrender-confirmation');
  await click(localPage, '继续游戏');
  assert.equal(await evaluate(localPage, `!!document.querySelector('[aria-label="投降确认"]')`), false);
  await evaluate(localPage, `document.querySelector('[aria-label="P1投降"]').click()`);
  await click(localPage, '确认投降');
  await wait(localPage, `document.body.innerText.includes('开启新一轮世界之旅')`);
  assert.match(await evaluate(localPage, `document.querySelector('[data-testid=game-result-duration]').textContent`), /^\d{2,}:\d{2}$/);
  assert.equal(await evaluate(localPage, `!!document.querySelector('[aria-label="P1投降"]')`), false);
  await snapshot(localPage, 'surrender-result');
  await click(localPage, '开启新一轮世界之旅');
  await click(localPage, '3 人');
  await evaluate(localPage, `(()=>{
    const toggles=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='AI');
    toggles[1].click();toggles[2].click();
  })()`);
  await click(localPage, '开启新对局');
  await wait(localPage, `!!document.querySelector('[aria-label="P1投降"]:not(:disabled)')`);
  await evaluate(localPage, `(()=>{
    window.autoAnimationFrames=[];
    const screen=document.querySelector('.game-screen');
    new MutationObserver(()=>{
      const rolling=!!screen.querySelector('[data-rolling=true]'),moving=!!screen.querySelector('[data-movement-from]');
      const phase=rolling&&moving?'overlap':rolling?'roll':moving?'move':'idle';
      const player=screen.querySelector('.player-card[data-current=true]')?.dataset.playerId;
      if(window.autoAnimationFrames.at(-1)?.phase!==phase)window.autoAnimationFrames.push({phase,player});
    }).observe(screen,{subtree:true,childList:true,attributes:true,attributeFilter:['data-rolling','data-movement-from']});
    const getRandomValues=crypto.getRandomValues.bind(crypto);
    let dieSample=0;
    crypto.getRandomValues=buffer=>{
      if (!(buffer instanceof Uint32Array) || buffer.length!==1) return getRandomValues(buffer);
      buffer[0]=dieSample++%2;
      return buffer;
    };
    screen.querySelector('[aria-label="P1投降"]').click();
  })()`);
  await click(localPage, '确认投降');
  await wait(localPage, `window.autoAnimationFrames.filter(frame=>frame.phase!=='idle').length>=4`);
  const autoFrames = await evaluate(localPage, `window.autoAnimationFrames.filter(frame=>frame.phase!=='idle').slice(0,4)`);
  assert.deepEqual(autoFrames.map(frame=>frame.phase), ['roll','move','roll','move']);
  assert.notEqual(autoFrames[0].player, autoFrames[2].player, 'The next computer rolls after the previous computer finishes moving');
  assert.deepEqual(errors, []);
  const report = { clients: 4, browsers: 'isolated browser contexts plus one local session', checks: ['invitation clipboard and join link', 'BGM button selection preserves settings draft and readiness', 'map mortgage confirmation and automatic debt settlement', 'entry menu', 'disabled matching', 'AI add/remove', 'random join', 'readiness', 'settings preserve readiness', 'nickname', '2v2 consent swap', 'only responsible player can roll', 'authoritative purchase synchronized', 'refresh returns same player without replay', 'only own takeover switch', 'original purchase dialog only for responsible player', 'online fullscreen purchase and exit restore toolbar', 'local fullscreen and exit restore toolbar', 'no presentation settings', 'pagehide disconnect and BFCache identity restore', 'closing last two actual tabs freezes complete game and clocks for two simulated minutes', 'expired room reconnect clears stale game screen and returns to lobby', 'room BGM selection/default/reconnect synchronization', 'all eight MP3 tracks decode and play', 'local BGM switches during fullscreen'], runtimeErrors: errors };
  writeFileSync(resolve(output, 'checks.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error('Browser errors:', errors); throw error;
} finally { socket?.close(); browser.kill(); await app.close(); }
