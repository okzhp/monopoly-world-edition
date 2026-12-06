import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';
import type { Command } from '@monopoly/protocol';

const store = new Store(':memory:');
const service = new RoomService(store, () => 100_000, 0);
const sessions = Array.from({ length: 4 }, () => store.authenticate().session.id);
const rpc = (who: string, type: string, payload: Record<string, unknown> = {}, extra: Partial<Command> = {}) => {
  const room = service.roomFor(who);
  return service.command(who, { id: randomUUID(), seq: store.session(who).seq + 1, roomId: room?.state.id, configRevision: room?.state.configRevision, decisionId: room ? `${room.state.gameId}:${room.state.decisionSerial}` : undefined, type, payload, ...extra });
};
const ok = (result: ReturnType<typeof rpc>) => assert.equal(result.ok, true, result.error);
try {
  ok(rpc(sessions[0], 'CREATE', { capacity: 4 }));
  const code = service.roomFor(sessions[0])!.state.code;
  for (const session of sessions.slice(1)) { ok(rpc(session, 'JOIN', { code })); ok(rpc(session, 'READY', { ready: true })); }
  ok(rpc(sessions[0], 'START'));
  let room = service.roomFor(sessions[0])!;
  const actor = room.engine!.getCurrentPlayer().id;
  const ownerSession = room.state.members.find(m => m.playerId === actor)!.sessionId!;
  const otherSession = room.state.members.find(m => m.playerId !== actor)!.sessionId!;
  assert.equal(rpc(otherSession, 'SURRENDER', { playerId: actor }).ok, false, 'Foreign seats cannot surrender the active player');
  room = service.roomFor(ownerSession)!;
  ok(rpc(ownerSession, 'MANAGED', { enabled: true }));
  assert.equal(rpc(ownerSession, 'SURRENDER').ok, false, 'Cancel managed play before a manual surrender');
  ok(rpc(ownerSession, 'MANAGED', { enabled: false }));
  assert.equal(rpc(ownerSession, 'SURRENDER', {}, { decisionId: 'stale' }).ok, false);
  room = service.roomFor(ownerSession)!;
  const player = room.engine!.getPlayer(actor)!;
  player.properties.push(1);
  Object.assign(room.engine!.getTileRuntime(1), { ownerId: actor, houses: 5, isMortgaged: true, mortgagePrincipal: 1_550_000 });
  const command: Command = { id: randomUUID(), seq: store.session(ownerSession).seq + 1, roomId: room.state.id, decisionId: `${room.state.gameId}:${room.state.decisionSerial}`, type: 'SURRENDER', payload: { playerId: 'someone-else' } };
  ok(service.command(ownerSession, command));
  const view = service.roomFor(ownerSession)!.public(100_000);
  assert.equal(view.game!.players.find(p => p.id === actor)!.isBankrupt, true, 'Only the authenticated seat is eliminated');
  assert.equal(view.game!.tiles[1].ownerId, null); assert.equal(view.game!.tiles[1].houses, 0);
  assert.equal(view.game!.tiles[1].isMortgaged, false); assert.equal(view.game!.tiles[1].mortgagePrincipal, undefined);
  assert.equal(view.events.filter(e => e.type === 'BANKRUPT').length, 1);
  ok(service.command(ownerSession, command));
  assert.equal(service.roomFor(ownerSession)!.public(100_000).events.filter(e => e.type === 'BANKRUPT').length, 1, 'A retried command never eliminates twice');
  const restored = new RoomService(store, () => 100_000, 0).roomFor(ownerSession)!;
  assert.equal(restored.engine!.getPlayer(actor)!.isBankrupt, true);
  assert.equal(restored.engine!.getTileRuntime(1).ownerId, null, 'Reconnection restores the released ownership');
  assert.equal(restored.engine!.getCurrentPlayer().id, view.game!.currentPlayerId);
  console.log('✅ Server surrender: authenticated seat, managed/stale rejection, ownership broadcast, idempotent retries, persisted recovery');
} finally { store.close(); }
