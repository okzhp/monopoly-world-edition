import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BGM_TRACKS, DEFAULT_BGM_ID } from '@monopoly/protocol';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';
import { startServer } from '../dist/index.js';

const store = new Store(':memory:'), service = new RoomService(store);
const host = store.authenticate().session.id, guest = store.authenticate().session.id;
const rpc = (who: string, type: string, payload: Record<string, unknown> = {}) => {
  const room = service.roomFor(who);
  return service.command(who, { id: randomUUID(), seq: store.session(who).seq + 1, type, payload, roomId: room?.state.id, configRevision: room?.state.configRevision, decisionId: room?.public(Date.now()).decision?.id });
};
assert(rpc(host, 'CREATE', { capacity: 2 }).ok);
assert.equal(service.roomFor(host)!.public(Date.now()).bgmId, DEFAULT_BGM_ID);
assert(rpc(guest, 'JOIN', { code: service.roomFor(host)!.state.code }).ok);
assert(rpc(guest, 'READY', { ready: true }).ok);
const revision = service.roomFor(host)!.state.configRevision;
for (const track of BGM_TRACKS) {
  assert(rpc(host, 'CONFIG', { config: {}, bgmId: track.id }).ok);
  assert.equal(service.roomFor(host)!.public(Date.now()).bgmId, track.id);
  assert.equal(service.roomFor(host)!.state.configRevision, revision);
  assert.equal(service.roomFor(host)!.member(guest)!.readyRevision, revision);
}
assert(rpc(host, 'CONFIG', { config: {}, bgmId: 'coconut' }).ok);
assert.equal(rpc(guest, 'CONFIG', { config: {}, bgmId: 'future' }).ok, false);
assert.equal(rpc(host, 'CONFIG', { config: {}, bgmId: '/arbitrary.mp3' }).ok, false);
assert.equal(service.roomFor(host)!.state.bgmId, 'coconut');
assert(rpc(host, 'CONFIG', { config: { turnTimeoutSeconds: 30 } }).ok);
assert.equal(service.roomFor(host)!.member(guest)!.readyRevision, service.roomFor(host)!.state.configRevision);
assert(rpc(guest, 'READY', { ready: false }).ok);
assert(rpc(host, 'CONFIG', { config: { turnTimeoutSeconds: 60 } }).ok);
assert.equal(service.roomFor(host)!.member(guest)!.readyRevision, null, '未准备的玩家不能被自动准备');
assert(rpc(guest, 'READY', { ready: true }).ok);
const restored = new RoomService(store);
assert.equal(restored.roomFor(host)!.state.bgmId, 'coconut');
assert(rpc(host, 'START').ok);
assert.equal(rpc(host, 'CONFIG', { config: {}, bgmId: 'future' }).ok, false);
assert.equal(service.roomFor(host)!.state.bgmId, 'coconut');
const playing = service.roomFor(host)!;
const { notBefore, configRevision, decisionSerial, clockAt, budgets } = playing.state;
assert.equal(rpc(guest, 'SET_BGM', { bgmId: 'future' }).ok, false);
assert.equal(rpc(host, 'SET_BGM', { bgmId: '/arbitrary.mp3' }).ok, false);
assert(rpc(host, 'SET_BGM', { bgmId: 'future' }).ok);
assert.equal(service.roomFor(host)!.state.bgmId, 'future');
assert.deepEqual(service.roomFor(host)!.state.budgets, budgets);
assert.equal(service.roomFor(host)!.state.configRevision, configRevision);
assert.equal(service.roomFor(host)!.state.decisionSerial, decisionSerial);
assert.equal(service.roomFor(host)!.state.clockAt, clockAt);
assert.equal(service.roomFor(host)!.state.notBefore, notBefore);
assert.equal(new RoomService(store).roomFor(host)!.state.bgmId, 'future');
const legacy = service.roomFor(host)!.save(); delete legacy.bgmId; store.saveRoom(legacy.id, legacy);
assert.equal(new RoomService(store).rooms.get(legacy.id)!.state.bgmId, DEFAULT_BGM_ID);
store.close();

const server = await startServer({ port: 0, host: '127.0.0.1', db: ':memory:' });
try {
  for (const track of BGM_TRACKS) {
    const url = `http://127.0.0.1:${server.port}${track.src}`;
    const bytes = readFileSync(fileURLToPath(new URL(`../../client/public${track.src}`, import.meta.url)));
    const head = await fetch(url, { method: 'HEAD' });
    assert.equal(head.status, 200); assert.equal(head.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(Number(head.headers.get('Content-Length')), bytes.length);
    const range = await fetch(url, { headers: { Range: 'bytes=0-15' } });
    assert.equal(range.status, 206); assert.equal(range.headers.get('Content-Range'), `bytes 0-15/${bytes.length}`);
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(0, 16));
    const tail = await fetch(url, { headers: { Range: 'bytes=-10' } });
    assert.equal(tail.status, 206); assert.deepEqual(Buffer.from(await tail.arrayBuffer()), bytes.subarray(-10));
    const invalid = await fetch(url, { headers: { Range: `bytes=${bytes.length}-` } });
    assert.equal(invalid.status, 416);
  }
} finally { await server.close(); }
console.log('✅ BGM: 8 tracks/default, host authority, readiness preserved, persistence/legacy defaults, in-game host changes and MP3 byte ranges');
