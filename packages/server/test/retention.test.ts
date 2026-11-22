import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';

const TEN_MINUTES = 600_000;
function setup(humans = 1) {
  const store = new Store(':memory:'); let now = 1_000_000;
  const service = new RoomService(store, () => now, 0);
  const sessions = Array.from({ length: humans }, () => store.authenticate().session.id);
  const rpc = (session: string, type: string, payload: Record<string, unknown> = {}) => {
    const room = service.roomFor(session);
    const receipt = service.command(session, { id: randomUUID(), seq: store.session(session).seq + 1, type, payload, roomId: room?.state.id, configRevision: room?.state.configRevision });
    assert.equal(receipt.ok, true, receipt.error);
  };
  rpc(sessions[0], 'CREATE', { capacity: 2 });
  const room = service.roomFor(sessions[0])!;
  if (humans === 1) rpc(sessions[0], 'ADD_AI', { seat: 1 });
  else { rpc(sessions[1], 'JOIN', { code: room.state.code }); rpc(sessions[1], 'READY', { ready: true }); }
  rpc(sessions[0], 'START');
  return { store, service, sessions, room, rpc, time: () => now, advance: (ms: number) => { now += ms; } };
}

// Start the retention period at the last human disconnect, independently of the last action.
{
  const f = setup(), owner = f.sessions[0], member = f.room.member(owner)!.id;
  f.advance(3_600_000); f.service.disconnect(owner);
  const offlineAt = f.time(), frozen = f.room.engine!.exportState(), budgets = structuredClone(f.room.state.budgets);
  assert.equal(f.room.state.emptySince, offlineAt);
  f.advance(TEN_MINUTES - 1); f.service.tick();
  assert.equal(f.room.state.phase, 'PLAYING');
  assert.deepEqual(f.room.engine!.exportState(), frozen); assert.deepEqual(f.room.state.budgets, budgets);
  f.service.connect(owner);
  assert.equal(f.room.member(owner)!.id, member); assert.equal(f.room.state.emptySince, null);
  f.service.disconnect(owner); const nextOfflineAt = f.time();
  assert.equal(f.room.state.emptySince, nextOfflineAt);
  f.advance(TEN_MINUTES - 1);
  const restored = new RoomService(f.store, f.time, 0), saved = restored.rooms.get(f.room.state.id)!;
  assert.equal(saved.state.emptySince, nextOfflineAt, '重启不能刷新无人期限');
  assert.equal(saved.state.phase, 'PLAYING');
  f.advance(1);
  // The reconnect itself must check expiration, even before the next server tick.
  restored.connect(owner);
  assert.equal(saved.state.phase, 'CLOSED'); assert.equal(restored.roomFor(owner), undefined);
  assert.equal(saved.member(owner)!.connected, false);
  assert.throws(() => restored.get(saved.state.id), /已关闭/);
  assert.deepEqual(saved.engine!.exportState(), frozen);
  assert.equal((f.store.loadRooms()[0] as { phase: string }).phase, 'CLOSED');
  f.store.close();
}

// A disconnected player does not start the empty-room deadline while another human is present.
{
  const f = setup(2);
  f.service.disconnect(f.sessions[0]); assert.equal(f.room.state.emptySince, null);
  f.advance(TEN_MINUTES + 1); f.service.tick(); assert.equal(f.room.state.phase, 'PLAYING');
  f.service.disconnect(f.sessions[1]); assert.equal(f.room.state.emptySince, f.time());
  const frozen = f.room.engine!.exportState();
  f.advance(TEN_MINUTES - 1); f.service.tick(); assert.equal(f.room.state.phase, 'PLAYING');
  f.advance(1); f.service.tick(); assert.equal(f.room.state.phase, 'CLOSED');
  assert.deepEqual(f.room.engine!.exportState(), frozen);
  f.store.close();
}

// Old saves derive the empty-room timestamp from the last disconnect; reboot cannot revive an expired game.
{
  const f = setup(); f.service.disconnect(f.sessions[0]);
  const save = f.room.save(); delete save.emptySince; f.store.saveRoom(save.id, save);
  f.advance(TEN_MINUTES);
  const restored = new RoomService(f.store, f.time, 0);
  assert.equal(restored.rooms.get(save.id)!.state.phase, 'CLOSED');
  f.store.close();
}

// Explicit abandonment by the final human has no recoverable seat, so close immediately.
{
  const f = setup(); f.rpc(f.sessions[0], 'LEAVE');
  assert.equal(f.room.state.phase, 'CLOSED'); assert.equal(f.service.roomFor(f.sessions[0]), undefined);
  f.store.close();
}
{
  const f = setup(2); f.rpc(f.sessions[0], 'LEAVE');
  assert.equal(f.room.state.phase, 'PLAYING');
  f.rpc(f.sessions[1], 'LEAVE');
  assert.equal(f.room.state.phase, 'CLOSED', '最后一名真人主动确认离开后立即关闭');
  f.store.close();
}
console.log('✅ Room retention: 10-minute boundary, frozen AI/clock, last-human timing, reconnect reset, restart/legacy expiry and explicit leave');
