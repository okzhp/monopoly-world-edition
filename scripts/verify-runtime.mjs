import assert from 'node:assert/strict';
import { mkdtemp, realpath, writeFile, copyFile, unlink, readdir, stat, rm, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const project = fileURLToPath(new URL('../', import.meta.url)), parent = await realpath(tmpdir());
const stage = await mkdtemp(join(parent, 'monopoly-runtime-'));
let server;
async function files(root) {
  const result = [];
  for (const item of await readdir(root, { withFileTypes: true })) {
    if (item.isSymbolicLink()) continue;
    const path = join(root, item.name);
    if (item.isDirectory()) result.push(...await files(path)); else result.push(path);
  }
  return result;
}
try {
  execFileSync(process.execPath, [join(project, 'scripts/prepare-runtime.mjs'), stage], { cwd: project, stdio: 'inherit', windowsHide: true });
  for (const file of ['package.json', 'package-lock.json']) await copyFile(join(project, file), join(stage, file));
  assert(process.env.npm_execpath, '请通过 npm run test:package 执行');
  execFileSync(process.execPath, [process.env.npm_execpath, 'ci', '--omit=dev', '--workspace=@monopoly/server', '--include-workspace-root=false', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: stage, stdio: 'inherit', windowsHide: true });
  for (const file of ['package.json', 'package-lock.json']) await unlink(join(stage, file));
  for (const dependency of ['three', 'react', 'react-dom', 'vite', 'typescript', 'esbuild', 'socket.io-client']) assert(!existsSync(join(stage, 'node_modules', dependency)), `${dependency} 不应出现在服务端依赖中`);
  const ownFiles = await files(join(stage, 'packages'));
  assert(!ownFiles.some(path => /\.(?:ts|map|md)$/.test(path) || /(?:MapSample|TravelDesignPreview)/.test(path)));
  const audio = ownFiles.filter(path => path.endsWith('.mp3')); assert.equal(audio.length, 8);
  const { startServer } = await import(pathToFileURL(join(stage, 'packages/server/dist/index.js')).href);
  server = await startServer({ port: 0, host: '127.0.0.1', db: ':memory:', presentationScale: 0 });
  const base = `http://127.0.0.1:${server.port}`;
  assert((await (await fetch(`${base}/api/health`)).json()).ok);
  const html = await (await fetch(base)).text(), entry = /src="(\/assets\/[^\"]+\.js)"/.exec(html)[1];
  const br = await fetch(base + entry, { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(br.headers.get('Content-Encoding'), 'br'); assert.equal(br.headers.get('Vary'), 'Accept-Encoding');
  assert(br.headers.get('Cache-Control').includes('immutable')); assert((await br.text()).length > 0);
  const gzip = await fetch(base + entry, { headers: { 'Accept-Encoding': 'br;q=0, gzip' } });
  assert.equal(gzip.headers.get('Content-Encoding'), 'gzip'); await gzip.arrayBuffer();
  const identity = await fetch(base + entry, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(identity.headers.get('Content-Encoding'), null); await identity.arrayBuffer();
  const range = await fetch(`${base}/bgm/starlight.mp3`, { headers: { Range: 'bytes=0-15' } });
  assert.equal(range.status, 206); assert.equal((await range.arrayBuffer()).byteLength, 16);
  const session = server.store.authenticate().session.id;
  function command(type, payload = {}) {
    const room = server.service.roomFor(session);
    const receipt = server.service.command(session, { id: randomUUID(), seq: server.store.session(session).seq + 1, type, payload, roomId: room?.state.id, configRevision: room?.state.configRevision, decisionId: room?.public(Date.now()).decision?.id });
    assert(receipt.ok, receipt.error);
  }
  command('CREATE', { capacity: 2 }); command('ADD_AI', { seat: 1 }); command('START');
  const room = server.service.roomFor(session); room.engine.diceRoller.enqueueRoll(1, 2); command('ROLL'); command('BUY');
  assert.equal(room.engine.getTileRuntime(3).ownerId, 'p1');
  const dependencies = await files(join(stage, 'node_modules'));
  const dependencyBytes = (await Promise.all(dependencies.map(file => stat(file)))).reduce((n, s) => n + s.size, 0);
  const entryBytes = (await stat(join(stage, 'packages/client/dist', entry))).size;
  const brotliBytes = (await stat(join(stage, 'packages/client/dist', entry + '.br'))).size;
  const report = { result: 'PASS', platformTested: process.platform + '/' + process.arch, dockerArm64Tested: false, runtimeDependencyBytes: dependencyBytes, runtimePayloadFiles: ownFiles.length, bgmCount: audio.length, homepageEntryBytes: entryBytes, homepageEntryBrotliBytes: brotliBytes, checks: ['isolated production dependencies', 'no source/maps/previews', 'all requested BGM files', 'health', 'br/gzip/identity/cache', 'MP3 range', 'create room/start/roll/buy'] };
  await mkdir(join(project, 'tmp'), { recursive: true });
  await writeFile(join(project, 'tmp/phase5-package-check.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} finally {
  if (server) await server.close();
  const target = await realpath(stage);
  if (dirname(target) !== parent || !basename(target).startsWith('monopoly-runtime-')) throw new Error('临时运行目录校验失败');
  await rm(target, { recursive: true, force: true });
}
