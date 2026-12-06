import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { getTile } from '@monopoly/core';
import { startServer } from '../dist/index.js';

const output = resolve(dirname(fileURLToPath(import.meta.url)), '../../../tmp/mobile-browser'); mkdirSync(output, { recursive: true });
const app = await startServer({ port: 0, host: '127.0.0.1', db: ':memory:' });
const browser = spawn(process.env.BROWSER_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--remote-debugging-port=9349', `--user-data-dir=${resolve(output, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let socket;
const errors = [], checks = [];
try {
  let version; for (let i = 0; i < 100; i++) { try { version = await (await fetch('http://127.0.0.1:9349/json/version')).json(); break; } catch { await sleep(100); } }
  assert(version?.webSocketDebuggerUrl, 'Browser did not start');
  socket = new WebSocket(version.webSocketDebuggerUrl); await new Promise(r => socket.addEventListener('open', r, { once: true }));
  let sequence = 0; const pending = new Map();
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.id) { const p = pending.get(value.id); pending.delete(value.id); value.error ? p.reject(value.error) : p.resolve(value.result); } if (value.method === 'Runtime.exceptionThrown') errors.push(value.params.exceptionDetails.exception?.description ?? value.params.exceptionDetails.text); });
  const send = (method, params = {}, sessionId) => new Promise((resolveSend, reject) => { const id = ++sequence; pending.set(id, { resolve: resolveSend, reject }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
  const evaluate = async (page, expression, userGesture = false) => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture }, page); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const wait = async (page, expression) => { for (let i = 0; i < 200; i++) { if (await evaluate(page, expression)) return; await sleep(50); } throw Error('Timed out: ' + expression + '\n' + await evaluate(page, 'document.body.innerText')); };
  const click = async (page, text) => {
    const match = `!e.disabled&&e.getClientRects().length&&e.textContent.replaceAll(' ','').trim().startsWith(${JSON.stringify(text.replaceAll(' ', '').trim())})`;
    await wait(page, `[...document.querySelectorAll('button')].some(e=>${match})`);
    return evaluate(page, `[...document.querySelectorAll('button')].find(e=>${match}).click()`, true);
  };
  const aria = async (page, label) => {
    await wait(page, `[...document.querySelectorAll('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']')].some(e=>e.getClientRects().length&&!e.disabled)`);
    return evaluate(page, `[...document.querySelectorAll('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']')].find(e=>e.getClientRects().length&&!e.disabled).click()`, true);
  };
  const resize = async (page, width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true }, page); await sleep(120); };
  const screenshot = async (page, name) => { await sleep(80); const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, page); writeFileSync(resolve(output, name + '.png'), Buffer.from(shot.data, 'base64')); };
  const newPage = async (legacyWake = false) => {
    const context = await send('Target.createBrowserContext'), target = await send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
    const { sessionId: page } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    await send('Page.enable', {}, page); await send('Runtime.enable', {}, page); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }, page);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__vibrations=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:pattern=>{window.__vibrations.push(pattern);return true}});" }, page);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__wakeRequests=0;window.__wakeReleases=0;window.__hopSounds=0;window.__audioContexts=[];
      ${legacyWake ? `delete Navigator.prototype.wakeLock;delete navigator.wakeLock;` : `Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{window.__wakeRequests++;const lock=new EventTarget();lock.released=false;lock.release=async()=>{lock.released=true;window.__wakeReleases++;lock.dispatchEvent(new Event('release'))};return lock;}}});`}
      const originalCreate=document.createElement.bind(document);document.createElement=(...args)=>{const e=originalCreate(...args);if(args[0]==='video')window.__wakeVideo=e;return e;};
      const Audio=window.AudioContext;if(Audio){window.AudioContext=class extends Audio {constructor(...args){super(...args);window.__audioContexts.push(this);}createOscillator(){const osc=super.createOscillator(),set=osc.frequency.setValueAtTime.bind(osc.frequency);osc.frequency.setValueAtTime=(value,...args)=>{if(osc.type==='triangle'&&value===320)window.__hopSounds++;return set(value,...args);};return osc;}};}
    ` }, page);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.boardTextDraws = new Map();
      window.maxKnightWidth = 0;
      window.firstPawnCenters = [];
      window.landingOutlines = 0;
      const originalStrokeRect = CanvasRenderingContext2D.prototype.strokeRect;
      CanvasRenderingContext2D.prototype.strokeRect = function(...args) {
        if (this.canvas.dataset?.testid === 'board-canvas' && this.lineWidth === 2.5 && this.strokeStyle === 'rgba(245, 158, 11, 0.85)') {
          window.landingOutlines++;
        }
        return originalStrokeRect.apply(this, args);
      };
      const originalFillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function(x, y, w, h) {
        if (this.canvas.dataset?.testid === 'board-canvas' && x === 0 && y === 0 && w === 1293.125 && h === 1050) this.firstPawn = true;
        return originalFillRect.call(this, x, y, w, h);
      };
      const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
        if (this.canvas.dataset?.testid === 'board-canvas' && args.length === 4 && Math.abs(args[2] / args[3] - 54 / 62) < .001) {
          window.maxKnightWidth = Math.max(window.maxKnightWidth, args[2]);
          if (this.firstPawn) {
            this.firstPawn = false;
            if (window.trackPawn) window.firstPawnCenters.push(args[0] + args[2] / 2);
          }
        }
        return originalDrawImage.call(this, image, ...args);
      };
      const originalFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, x, y, ...rest) {
        if (this.canvas.dataset?.testid === 'board-canvas') {
          if (text === '抵押中') window.mortgageFontPx = parseFloat(this.font.split(' ').find(part => part.endsWith('px')) ?? '0');
          const {a,b,c,d,e,f} = this.getTransform();
          const boardX = (a*x+c*y+e)*1293.125/this.canvas.width;
          const boardY = (b*x+d*y+f)*1050/this.canvas.height;
          if ((boardX < 145 || boardX > 1148.125) && boardY > 145 && boardY < 905) {
            const upright = a > 0 && d > 0 && Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6;
            window.boardTextDraws.set(JSON.stringify([text, boardX, boardY]), {text, boardX, boardY, upright, font:this.font});
          }
        }
        return originalFillText.call(this, text, x, y, ...rest);
      };
    ` }, page);
    await resize(page, 844, 390); await send('Page.navigate', { url: `http://127.0.0.1:${app.port}` }, page); await wait(page, `document.querySelectorAll('.r-choice').length===2`); return page;
  };
  const bounds = (page, selector) => evaluate(page, `(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
  const touch = (page, type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 2, radiusY: 2 })) }, page);
  const tap = async (page, x, y) => { await touch(page, 'touchStart', [[x, y]]); await touch(page, 'touchEnd', []); await sleep(80); };
  const tapTile = async (page, id) => { const r = await bounds(page, '[data-testid=board-canvas]'), w = 1293.125, h = 1050, k = 145, col = (w - 2 * k) / 9,row=(h-2*k)/9;const x=id<10?w-k-(id-.5)*col:id<20?k/2:id<30?k+(id-20-.5)*col:w-k/2;const y=id<10?h-k/2:id<20?h-k-(id-10-.5)*row:id<30?k/2:k+(id-30-.5)*row;await tap(page,r.x+x*r.w/w,r.y+y*r.h/h); };
  const verifyDeed = async(page,selector) => {
    await sleep(100);
    const result=await evaluate(page,`(()=>{const c=document.querySelector('[data-testid=board-canvas]').getBoundingClientRect(),d=document.querySelector(${JSON.stringify(selector)}),r=d.getBoundingClientRect(),k=145/1050*c.height;return {inside:r.left>=c.left+k-1&&r.right<=c.right-k+1&&r.top>=c.top+k-1&&r.bottom<=c.bottom-k+1,scroll:[...d.querySelectorAll('.buy-rent-block,.property-card-body')].map(e=>e.scrollHeight-e.clientHeight),card:{x:r.x,y:r.y,w:r.width,h:r.height},canvas:{x:c.x,y:c.y,w:c.width,h:c.height},vars:d.parentElement.getAttribute('style')}})()`);
    if(!result.inside||result.scroll.some(n=>n>1))await screenshot(page,'deed-layout-failed');
    assert(result.inside&&result.scroll.every(n=>n<=1),JSON.stringify(result));
  };
  const verifyLayout = async (page, count) => {
    await wait(page, `document.querySelectorAll('.mobile-player-summary').length===${count} && document.querySelector('.board-viewport').dataset.zoom`);
    assert.equal(await evaluate(page, `getComputedStyle(document.querySelector('.game-screen>header')).display`), 'none');
    const boxes = await evaluate(page, `['.mobile-map-pane','.mobile-info-pane','.mobile-tool-rail'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,right:r.right,h:r.height,bottom:r.bottom}})`);
    for (let i = 1; i < boxes.length; i++) { assert(boxes[i].x >= boxes[i - 1].right - 1, 'Columns must not overlap'); assert(Math.abs(boxes[i].h - boxes[0].h) < 1, 'Map, players and tools share height'); }
    assert(boxes.at(-1).right <= (await evaluate(page, 'innerWidth')) + 1, 'Toolbar fits the viewport');
    assert.equal(await evaluate(page, `(()=>{
      const pane=document.querySelector('.mobile-info-pane').getBoundingClientRect();
      const players=[...document.querySelectorAll('.mobile-player-summary')].map(e=>e.getBoundingClientRect());
      return players.every((r,i)=>Math.abs(r.left-pane.left)<1&&Math.abs(r.width-pane.width)<1&&Math.abs(r.height-players[0].height)<1&&
        r.top>=(i?players[i-1].bottom:pane.top)-1&&r.bottom<=pane.bottom+1);
    })()`), true, 'Players split the sidebar into equal vertical rows');
    assert.equal(await evaluate(page, `(()=>{
      const board=document.querySelector('[data-testid=board-canvas]').getBoundingClientRect();
      const controls=document.querySelector('.mobile-controls-pane').getBoundingClientRect();
      const hud=document.querySelector('.mobile-board-hud').getBoundingClientRect();
      const info=document.querySelector('[data-testid=board-center-info]').getBoundingClientRect();
      const marginX=board.width*145/1293.125, marginY=board.height*145/1050;
      const parts=[...document.querySelector('[data-testid=board-center-info]>div').children].map(e=>e.getBoundingClientRect());
      const verticalGaps=[info.top-hud.top,controls.top-info.bottom,hud.bottom-controls.bottom];
      return controls.left>=board.left+marginX&&controls.right<=board.right-marginX&&
        info.top>=board.top+marginY&&controls.bottom<=board.bottom-marginY&&
        Math.min(...verticalGaps)>0&&Math.max(...verticalGaps)-Math.min(...verticalGaps)<1&&
        parts.every(r=>Math.abs((r.top+r.bottom)/2-(parts[0].top+parts[0].bottom)/2)<1&&r.bottom<=controls.top);
    })()`), true, 'Room status and controls sit evenly inside the board margin');
    assert.equal(await evaluate(page, `document.querySelectorAll('.dice-controls button:disabled').length`), 0);
    assert.equal(await evaluate(page, `document.querySelectorAll('[data-testid="dice-panel"]').length`), 1, 'One controller, no duplicate roll listeners');
    assert.equal(await evaluate(page, `[...document.querySelectorAll('.mobile-player-summary')].every(e=>e.querySelector('.player-avatar').naturalWidth>0 && e.querySelector('.player-card-status .player-pawn') && Math.abs(e.querySelector('.player-avatar').getBoundingClientRect().height-e.clientHeight)<2 && e.querySelector('.player-assets').getBoundingClientRect().bottom<e.querySelector('.player-card-status').getBoundingClientRect().bottom)`), true, 'Pixel avatars, player tokens and combined assets fit');
  };
  const configureLocal = async (page, count, team = false) => {
    await aria(page, '开局设置'); await click(page, team ? '2v2团队对战' : '个人对战');
    if (!team) await click(page, `${count}人`);
    assert.equal(await evaluate(page, `document.querySelector('[aria-label="回合思考时长"]').value`), '18');
    await evaluate(page, `(()=>{const e=document.querySelector('[aria-label="回合思考时长"]');e.value='0';e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    for (let i = 0; i < count; i++) await evaluate(page, `[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='人类')[${i}].click()`);
    await click(page, '开启新对局'); await verifyLayout(page, count);
  };

  const local = await newPage(); await click(local, '本地游戏'); await verifyLayout(local, 2); await screenshot(local, 'local-two-844');
  const verifySideLabels = async page => {
    const leftSideIds = Array.from({ length: 9 }, (_, i) => i + 11);
    const rightSideIds = Array.from({ length: 9 }, (_, i) => i + 31);
    const draws = await evaluate(page, '[...window.boardTextDraws.values()]');
    for (const id of [...leftSideIds, ...rightSideIds]) {
      const tile = getTile(id), amount = tile.price ?? tile.taxAmount;
      if (amount === undefined) continue;
      const name = draws.find(draw => draw.text === tile.name);
      assert.ok(name?.upright, tile.name + ' must be drawn horizontally');
      assert.doesNotMatch(name.font, /bold|\b[6-9]00\b/, tile.name + ' uses regular weight');
      const price = draws.find(draw => draw.text === String(amount / 10000) && Math.abs(draw.boardX - name.boardX) < 1 && name.boardY - draw.boardY > 0 && name.boardY - draw.boardY < 60);
      assert.ok(price?.upright, tile.name + ' has a horizontal price above its name');
      assert.match(price.font, /bold|\b[6-9]00\b/, tile.name + ' price uses bold weight');
    }
  };
  await verifySideLabels(local);
  checks.push('side tile names and prices render horizontally, with prices above names');
  assert.deepEqual(await evaluate(local, `['body','.game-screen','.board-surface','.dice-panel','.player-assets'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor)`), ['rgb(32, 60, 51)','rgb(32, 60, 51)','rgb(231, 231, 231)','rgb(200, 200, 200)','rgb(167, 173, 170)']);
  await configureLocal(local, 3); await screenshot(local, 'local-three-844');
  await configureLocal(local, 4, true); await screenshot(local, 'local-team-four-844'); checks.push('local 2/3/4-player and 2v2 vertical player list with board-centered controls');
  for (const [width, height] of [[932, 430], [667, 375], [740, 320], [568, 320]]) { await resize(local, width, height); await verifyLayout(local, 4); await screenshot(local, `layout-${width}-${height}`); }
  checks.push('height fit and compact fallback on four landscape sizes'); await resize(local, 844, 390);
  for(const [width,height] of [[844,390],[667,375],[740,320]]) {
    await resize(local,width,height);
    for(const id of [1,5,12]) {
      await tapTile(local,id);
      try {await wait(local,`!!document.querySelector('.property-card')`);}catch(error){await screenshot(local,'deed-tap-failed');throw Error(`Deed ${id} at ${width}×${height}: ${error.message}`);}
      await verifyDeed(local,'.property-card');if(id===1)await screenshot(local,`dense-property-${width}-${height}`);
      await tap(local, 4, height / 2); await wait(local, `!document.querySelector('.property-card')`);
    }
  }
  await resize(local,844,390);checks.push('city, station and utility deeds fit inside map centre without scrolling on three landscape sizes');
  const before = await bounds(local, '.mobile-map-pane'); await aria(local, '查看详细日志'); await wait(local, `!document.querySelector('.mobile-player-summary')&&!!document.querySelector('.embedded-event-log')`);
  assert.deepEqual(await bounds(local, '.mobile-map-pane'), before); await screenshot(local, 'embedded-logs'); await aria(local, '返回玩家列表'); await verifyLayout(local, 4); checks.push('logs replace players without resizing the map');
  const viewport = await bounds(local, '.board-viewport'), cx = viewport.x + viewport.w / 2, cy = viewport.y + viewport.h * .12;
  await touch(local, 'touchStart', [[cx - 30, cy], [cx + 30, cy]]); await touch(local, 'touchMove', [[cx - 45, cy], [cx + 45, cy]]); await touch(local, 'touchMove', [[cx - 65, cy], [cx + 65, cy]]); await touch(local, 'touchEnd', []);
  await wait(local, `Number(document.querySelector('.board-viewport').dataset.zoom)>1.5`); assert.equal(await evaluate(local, `!!document.querySelector('[role=dialog]')`), false);
  await touch(local, 'touchStart', [[cx, cy]]); await touch(local, 'touchMove', [[cx + 60, cy - 20]]); await touch(local, 'touchEnd', []);
  // The current map uses gestures rather than a separate reset toolbar.
  await touch(local, 'touchStart', [[cx - 80, cy], [cx + 80, cy]]); await touch(local, 'touchMove', [[cx - 10, cy], [cx + 10, cy]]); await touch(local, 'touchEnd', []);
  await wait(local, `Number(document.querySelector('.board-viewport').dataset.zoom)===1`); await tapTile(local, 7); await wait(local, `document.querySelector('[aria-label="机会地块详情"]')?.textContent.includes('抽一张机会卡')`);
  assert.equal(await evaluate(local, `(()=>{
    const dialog=document.querySelector('[aria-label="机会地块详情"]'), card=dialog.querySelector('.deed-sheet'), notes=dialog.querySelector('.deed-notes');
    return card.getBoundingClientRect().bottom-notes.getBoundingClientRect().bottom<15 && !dialog.querySelector('.deed-header button');
  })()`), true, 'Short Chance dialog fits its content without a header close button');
  await tap(local, 4, 195); await wait(local, `!document.querySelector('.property-card')`); checks.push('pinch, pan and content-sized Chance details');
  await aria(local, 'P1玩家信息');
  assert.equal(await evaluate(local, `!document.querySelector('[role=dialog]') && !!document.querySelector('.mobile-player-summary .player-card-status [aria-label="P1托管"]')`), true);
  await aria(local, 'BGM控制'); await wait(local, `!!document.querySelector('[aria-label="BGM设置"]')`); assert.equal(await evaluate(local, `document.querySelector('[aria-label="本地BGM"]').options.length`), 8); await aria(local, '关闭BGM设置');
  await aria(local, '进入全屏'); await wait(local, `!!document.fullscreenElement`); await aria(local, '退出全屏'); await wait(local, `!document.fullscreenElement`); checks.push('mobile player cards do not open a dialog; takeover, BGM and fullscreen remain available');
  await resize(local, 390, 844); await wait(local, `!!document.querySelector('[aria-label="请横屏游戏"]')`); assert.equal(await evaluate(local, `document.querySelector('.game-screen').getAttribute('data-game-paused')`), 'true'); await resize(local, 844, 390); await wait(local, `!document.querySelector('[aria-label="请横屏游戏"]')`); checks.push('portrait guard pauses local play');
  await aria(local, '离开游戏'); await wait(local, `!!document.querySelector('[aria-label="离开游戏确认"]')`); await click(local, '继续游戏'); assert.equal(await evaluate(local, `!!document.querySelector('.game-screen')`), true); checks.push('leave confirmation retains game on cancel');
  await aria(local, '离开游戏'); await click(local, '确认离开'); await wait(local, `document.querySelectorAll('.r-choice').length===2`);

  const online = await newPage(); await click(online, '联机游戏'); await wait(online, `document.querySelector('.r-prototype')?.textContent.includes('已连接')`); await click(online, '创建房间'); await click(online, '2人'); await evaluate(online, `document.querySelector('form').requestSubmit()`);
  await wait(online, `!!document.querySelector('.r-room-id')`); await click(online, '添加电脑'); await wait(online, `!document.querySelector('.r-empty')`);
  await click(online, '设置'); assert.equal(await evaluate(online, `document.querySelector('[aria-label="房间思考时长"]').value`), '18');
  await evaluate(online, `(()=>{const e=document.querySelector('[aria-label="房间思考时长"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'60');e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await evaluate(online, `[...document.querySelectorAll('.r-switchline')].find(l=>l.textContent.includes('自由交易')).querySelector('input').click()`);
  await click(online, '保存设置'); await wait(online, `document.querySelector('.r-config-summary')?.textContent.includes('60 秒')`); await click(online, '开始游戏'); await verifyLayout(online, 2);
  await verifySideLabels(online);
  const room = [...app.service.rooms.values()][0];
  const player = room.engine.getCurrentPlayer();
  player.position = 10;
  player.inJail = true;
  app.service.publish(room);
  await wait(online, `!!document.querySelector('.mobile-jail-actions .jail-options')`);
  assert.equal(await evaluate(online, `!!document.querySelector('.dice-panel .jail-options')`), false);
  await click(online, '交保释金');
  await wait(online, `!document.querySelector('.mobile-jail-actions') && !!document.querySelector('.dice-roll-target:not(:disabled)[aria-label$="掷骰"]')`);
  assert.equal(player.inJail, false);
  player.position = 0;
  app.service.publish(room);
  checks.push('mobile bail is available directly below the player cards');
  room.engine.diceRoller.enqueueRoll(2, 2);
  const originalDice = await bounds(online, '[data-testid=dice-cube]');
  assert.ok(originalDice.w >= 60, 'Mobile dice leave a comfortable tap target in the board center');
  const actionLabels = page => evaluate(page, `[...document.querySelectorAll('.dice-controls button')].map(b=>b.textContent.trim())`);
  const actionsFillRow = `(()=>{
    const row=document.querySelector('.turn-action-row'), box=row.getBoundingClientRect();
    const buttons=[...row.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
    return buttons.length>0&&Math.abs(buttons[0].left-box.left)<1&&Math.abs(buttons.at(-1).right-box.right)<1&&
      buttons.every(r=>Math.abs(r.width-buttons[0].width)<1&&Math.abs(r.height-box.height)<1&&Math.abs(r.top-box.top)<1);
  })()`;
  assert.deepEqual(await actionLabels(online), []);
  player.properties.push(1);
  Object.assign(room.engine.getTileRuntime(1), {ownerId: player.id, isMortgaged: true});
  app.service.publish(room);
  await wait(online, `!!document.querySelector('[data-testid=redeem-action]')`);
  await wait(online, `window.mortgageFontPx>20`);
  assert.deepEqual(await actionLabels(online), ['赎回']);
  assert.equal(await evaluate(online, actionsFillRow), true);
  const eventsBefore = room.engine.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length;
  await evaluate(online, `window.trackPawn=true;window.firstPawnCenters=[]`);
  const roll = await bounds(online, '.dice-roll-target'); await tap(online, roll.x + roll.w / 2, roll.y + roll.h / 2);
  await wait(online, `!!document.querySelector('[data-rolling="true"]')`);
  app.service.publish(room); // A state-only update delivers the authoritative destination while the dice still roll.
  assert.equal(await evaluate(online, `!!document.querySelector('[data-testid=action-popup]')`), false);
  await wait(online, `document.querySelector('[data-testid=action-popup]')?.textContent.includes('前进到所得税')`);
  const column = (1293.125 - 290) / 9;
  const destinationX = 1293.125 - 145 - 3.5 * column;
  assert.equal(await evaluate(online, `window.firstPawnCenters.every(x => x > ${destinationX + 8})`), true,
    'The move notice is visible before the token reaches the destination');
  assert.equal(await evaluate(online, `(()=>{
    const notice=document.querySelector('[data-testid=action-popup]').getBoundingClientRect();
    const controls=document.querySelector('.mobile-controls-pane').getBoundingClientRect();
    const info=document.querySelector('[data-testid=board-center-info]'), rect=info.getBoundingClientRect();
    const timer=getComputedStyle(document.querySelector('.operation-countdown'));
    return getComputedStyle(info).visibility==='hidden'&&notice.bottom<=controls.top&&
      Math.abs((notice.top+notice.bottom)/2-(rect.top+rect.bottom)/2)<1&&parseFloat(timer.fontSize)<=16;
  })()`), true, 'The notice covers the room status and keeps the countdown compact');
  assert.deepEqual(await actionLabels(online), []);
  await screenshot(online, 'notice-above-controls');
  await wait(online, `document.querySelector('.dice-panel').textContent.includes('总计：4')`);
  assert.equal(await evaluate(online, `document.querySelector('.dice-panel').textContent.includes('1/3')`), false);
  assert.equal(room.engine.getEventHistory().filter(e => e.type === 'DICE_ROLLED').length, eventsBefore + 1);
  await wait(online, 'window.maxKnightWidth > 56');
  assert.equal(await evaluate(online, `window.__vibrations.filter(Array.isArray).length`), 1); checks.push('tap to roll and continue doubles, one mobile vibration pattern');
  await wait(online, `!!document.querySelector('.dice-roll-target:not(:disabled)')`);
  assert.equal(await evaluate(online, 'window.landingOutlines'), 0, 'The board does not draw the active token landing outline');
  const pawnCenters = await evaluate(online, `window.trackPawn=false;window.firstPawnCenters`);
  assert.ok(pawnCenters[0] > 1150 && Math.abs(pawnCenters.at(-1) - destinationX) < 2);
  const firstArrival = pawnCenters.findIndex(x => x <= destinationX + 8);
  assert.ok(pawnCenters.slice(0, firstArrival).some(x => x < 1150 && x > destinationX + column), 'The token visibly crosses intermediate cells before reaching the destination');
  assert.ok(pawnCenters.slice(firstArrival).every(x => x <= destinationX + 8), 'The token never flashes at its destination and then jumps back');
  checks.push('actual canvas frames show sequential movement even when a state-only update arrives during the dice roll');
  checks.push('the move notice starts before arrival and the destination has no yellow outline');
  room.engine.diceRoller.enqueueRoll(2, 3); await evaluate(online, `document.querySelector('.dice-roll-target:not(:disabled)').click()`, true); await wait(online, `!!document.querySelector('[aria-label="购买莫斯科"]')`);
  const purchase = await evaluate(online, `(()=>{const d=document.querySelector('[aria-label="购买莫斯科"]');return [...d.querySelectorAll('.buy-actions button')].map(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,h:r.height}})})()`);
  await screenshot(online, 'online-mobile-purchase');
  assert.equal(await evaluate(online, `(()=>{const e=document.querySelector('.buy-rent-block');return e.scrollHeight<=e.clientHeight+1&&getComputedStyle(document.querySelector('.buy-decision-card h2')).fontSize==='13px'})()`), true, 'All six rent tiers fit without scrolling');
  await verifyDeed(online,'.buy-decision-card');
  const audioStatus=await evaluate(online, `({hops:window.__hopSounds,states:window.__audioContexts.map(c=>c.state)})`);
  assert(audioStatus.hops>0&&audioStatus.states.includes('running'), 'Mobile step audio: '+JSON.stringify(audioStatus));
  assert(purchase.every(r => r.top >= 0 && r.bottom <= 390 && r.h >= 28), JSON.stringify(purchase)); assert.equal(await evaluate(online, `getComputedStyle(document.querySelector('[aria-label="购买莫斯科"]')).backdropFilter`), 'none'); await click(online, '购买');
  await wait(online, `!document.querySelector('[aria-label="购买莫斯科"]')`); assert.equal(room.engine.getTileRuntime(9).ownerId, room.engine.getCurrentPlayer().id); await screenshot(online, 'online-mobile-game'); checks.push('mobile authoritative purchase has visible touch buttons and clear backdrop');
  await wait(online, `!!document.querySelector('.end-turn-button:not(:disabled)')`);
  await wait(online, `!!document.querySelector('.mobile-player-summary:not(.is-current) .player-card-trade')`);
  await evaluate(online, `document.querySelector('.mobile-player-summary:not(.is-current) .player-card-trade').click()`);
  await wait(online, `!!document.querySelector('.network-trade-sheet')`);
  await evaluate(online, `[...document.querySelectorAll('.network-trade-sheet button')].find(b=>b.textContent.trim()==='关闭').click()`);
  checks.push('mobile trade opens from a dedicated button on the other player card');
  await wait(online, `!!document.querySelector('[data-testid=mortgage-action]')&&!!document.querySelector('[data-testid=redeem-action]')`);
  const laterDice = await bounds(online, '[data-testid=dice-cube]');
  for (const key of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(laterDice[key]-originalDice[key])<1, 'Dice retain their geometry when actions appear');
  const verifyActionOrder = `(()=>{
    const row=document.querySelector('.turn-action-row'), dice=document.querySelector('[data-testid=dice-cube]').getBoundingClientRect();
    return [...row.children].map(button=>button.textContent.trim()).join('|')==='结束回合|抵押|赎回' &&
      row.getBoundingClientRect().top>=dice.bottom && (${actionsFillRow});
  })()`;
  assert.equal(await evaluate(online, verifyActionOrder), true);
  for (const height of [320, 300]) {
    await resize(online, 740, height);
    assert.equal(await evaluate(online, verifyActionOrder), true);
  }
  await resize(online, 844, 390);
  const mortgaged = room.engine.getTileRuntime(1);
  mortgaged.isMortgaged = false;
  app.service.publish(room);
  await wait(online, `!!document.querySelector('[data-testid=mortgage-action]')&&!document.querySelector('[data-testid=redeem-action]')`);
  assert.deepEqual(await actionLabels(online), ['结束回合', '抵押']);
  assert.equal(await evaluate(online, actionsFillRow), true);
  mortgaged.isMortgaged = true;
  app.service.publish(room);
  checks.push('mobile dice stay fixed as buttons appear only when usable, with both property actions sharing a row');
  const budget = room.state.budgets[room.context().key]; await resize(online, 390, 844); await wait(online, `document.querySelector('[aria-label="请横屏游戏"]')?.textContent.includes('继续计时')`); await sleep(300); assert(room.state.budgets[room.context().key] <= budget); await resize(online, 844, 390); checks.push('portrait does not pause the online authority');
  await wait(online, `document.querySelector('.game-stage-mobile').dataset.screenAwake==='native'`);
  const vibrations = await evaluate(online, `window.__vibrations.filter(Array.isArray).length`);
  const aiRolls = room.engine.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length;
  room.engine.diceRoller.enqueueRoll(2,3);
  await wait(online,`[...document.querySelectorAll('.dice-controls button')].some(e=>!e.disabled&&e.textContent.includes('结束回合'))`);
  await evaluate(online,`[...document.querySelectorAll('.dice-controls button')].find(e=>!e.disabled&&e.textContent.includes('结束回合')).click()`,true);
  for(let i=0;i<160 && room.engine.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length===aiRolls;i++)await sleep(50);
  await wait(online, `!!document.querySelector('[data-rolling="true"]')`);
  assert.equal(await evaluate(online, `window.__vibrations.filter(Array.isArray).length`),vibrations,'Other player/AI dice do not vibrate');
  await wait(online, `!!document.querySelector('.dice-roll-target:not(:disabled)')`);
  const ownRolls=room.engine.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length;
  room.engine.diceRoller.enqueueRoll(1,2);await click(online,'托管');
  for(let i=0;i<160 && room.engine.getEventHistory().filter(e=>e.type==='DICE_ROLLED').length===ownRolls;i++)await sleep(50);
  await wait(online, `!!document.querySelector('[data-rolling="true"]')`);
  assert.equal(await evaluate(online, `window.__vibrations.filter(Array.isArray).length`),vibrations,'Own takeover dice do not vibrate');
  assert.equal(await evaluate(online, `document.querySelector('.game-stage-mobile').dataset.screenAwake`),'native','Takeover keeps the screen awake');
  await click(online,'取消托管');checks.push('own manual vibration only; AI and own takeover remain silent with screen awake');
  await aria(online, '离开游戏'); await click(online, '确认离开'); await wait(online, `!document.querySelector('.online-game')`); assert.equal(room.state.phase, 'CLOSED'); checks.push('mobile leave closes the last-human room');
  assert.equal(await evaluate(online, `window.__wakeReleases>0`),true,'Leaving releases native screen lock');
  const fallbackPage=await newPage(true);await click(fallbackPage,'本地游戏');
  await aria(fallbackPage,'查看详细日志');await wait(fallbackPage,`document.querySelector('.game-stage-mobile').dataset.screenAwake==='fallback'`);
  assert.equal(await evaluate(fallbackPage,`window.__wakeVideo&&!window.__wakeVideo.paused`),true,'Legacy/HTTP fallback plays its local silent video');
  await aria(fallbackPage, '返回玩家列表');
  await aria(fallbackPage, 'P1投降');
  await wait(fallbackPage, `!!document.querySelector('[aria-label="投降确认"]')`);
  assert.equal(await evaluate(fallbackPage, `(()=>{const r=document.querySelector('[aria-label="投降确认"]>div').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`), true, 'Surrender confirmation fits the phone viewport');
  await screenshot(fallbackPage, 'surrender-confirmation');
  await click(fallbackPage, '继续游戏');
  await aria(fallbackPage, 'P1玩家信息');
  assert.equal(await evaluate(fallbackPage, `!document.querySelector('[role=dialog]') && !!document.querySelector('.mobile-player-summary .player-card-status [aria-label="P1投降"]')`), true);
  await aria(fallbackPage, 'P1投降');
  await click(fallbackPage, '确认投降');
  await wait(fallbackPage, `!!document.querySelector('.game-result-plot svg')`);
  assert.equal(await evaluate(fallbackPage, `document.querySelector('[data-testid=game-result-duration]').textContent`),
    await evaluate(fallbackPage, `document.querySelector('[data-testid=game-elapsed] time').textContent`));
  for (const [width, height] of [[844,390],[667,375],[740,320]]) {
    await resize(fallbackPage, width, height);
    await wait(fallbackPage, `document.querySelector('.game-screen').clientHeight <= ${height}`);
    assert.equal(await evaluate(fallbackPage, `(()=>{
      const result=document.querySelector('.game-result-card'), plot=result.querySelector('.game-result-plot svg'), bounds=plot.getBoundingClientRect();
      const duration=result.querySelector('[data-testid=game-result-duration]').getBoundingClientRect();
      const header=result.querySelector('.game-result-header').getBoundingClientRect();
      const graph=plot.getBBox(), matrix=plot.getScreenCTM(), first=new DOMPoint(graph.x,graph.y).matrixTransform(matrix),
        last=new DOMPoint(graph.x+graph.width,graph.y+graph.height).matrixTransform(matrix);
      return duration.height>0 && duration.left>=header.left && duration.right<=header.right && duration.bottom<=header.bottom &&
        bounds.height>=150 && first.x>=bounds.left-1 && first.y>=bounds.top-1 && last.x<=bounds.right+1 && last.y<=bounds.bottom+1 &&
        bounds.bottom<=result.querySelector('.game-result-footer').getBoundingClientRect().top &&
        bounds.top>=result.querySelector('.game-result-tabs').getBoundingClientRect().bottom &&
        document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)?.closest('.game-result-plot')!==null;
    })()`), true, 'Entire chart stays visible at ' + width + '×' + height);
    await screenshot(fallbackPage, 'game-result-' + width + '-' + height);
  }
  checks.push('surrender from the player status row, final duration, and unclipped graph on three landscape sizes');
  assert.equal(await evaluate(fallbackPage,`window.__wakeVideo.paused`),true,'Ending the game stops the fallback');
  checks.push('native and legacy/HTTP screen-awake acquisition and cleanup');

  const onlineResult = await newPage();
  await click(onlineResult, '联机游戏');
  await wait(onlineResult, `document.querySelector('.r-prototype')?.textContent.includes('已连接')`);
  await click(onlineResult, '创建房间'); await click(onlineResult, '2人');
  await evaluate(onlineResult, `document.querySelector('form').requestSubmit()`);
  await click(onlineResult, '添加电脑'); await click(onlineResult, '开始游戏');
  await wait(onlineResult, `!!document.querySelector('.online-game')`);
  const resultRoom = [...app.service.rooms.values()].find(room => room.state.phase === 'PLAYING');
  resultRoom.engine.startedAt = Date.now() - 125_000;
  const host = resultRoom.state.members.find(member => member.id === resultRoom.state.hostId);
  await aria(onlineResult, host.nickname + '投降'); await click(onlineResult, '确认投降');
  await wait(onlineResult, `!!document.querySelector('[data-testid=game-result-duration]')`);
  const resultSnapshot = resultRoom.engine.getSnapshot();
  const durationSeconds = Math.floor((resultSnapshot.endedAt - resultSnapshot.startedAt) / 1000);
  assert.ok(durationSeconds >= 125);
  assert.equal(await evaluate(onlineResult, `document.querySelector('[data-testid=game-result-duration]').dateTime`), `PT${durationSeconds}S`);
  checks.push('online result duration matches authoritative start and end times');

  await send('Emulation.setTouchEmulationEnabled', { enabled: false }, local); await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false }, local); await click(local, '本地游戏');
  await wait(local, `!!document.querySelector('.game-stage-desktop')`); assert.equal(await evaluate(local, `!!document.querySelector('.mobile-ui')`), false); assert.equal(await evaluate(local, `Math.abs(document.querySelector('[data-testid=board-canvas]').getBoundingClientRect().width-1293.125)<1`), true); checks.push('narrow mouse-driven desktop keeps the original unscaled board');
  assert.deepEqual(errors, []);
  const report = { checks, runtimeErrors: errors, vibration: 'API invocation verified with a stub; hardware support requires device validation' };
  writeFileSync(resolve(output, 'checks.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} catch (error) { console.error('Mobile browser errors:', errors); throw error; }
finally { socket?.close(); browser.kill(); await app.close(); }
