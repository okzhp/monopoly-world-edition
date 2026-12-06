import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';
import type { Command } from '@monopoly/protocol';

for (const automatic of [false, true]) {
  const store = new Store(':memory:'), service = new RoomService(store, () => 100_000, 0);
  const sessions = [store.authenticate().session.id, store.authenticate().session.id];
  const command = (session: string, type: string, payload: Record<string, unknown> = {}): Command => {
    const room = service.roomFor(session);
    return { id: randomUUID(), seq: store.session(session).seq + 1, roomId: room?.state.id, configRevision: room?.state.configRevision,
      decisionId: room ? `${room.state.gameId}:${room.state.decisionSerial}` : undefined, type, payload };
  };
  const rpc = (session: string, type: string, payload: Record<string, unknown> = {}) => {
    const result = service.command(session, command(session, type, payload)); assert.equal(result.ok, true, result.error);
  };
  try {
    rpc(sessions[0], 'CREATE', { capacity: 2 });
    rpc(sessions[1], 'JOIN', { code: service.roomFor(sessions[0])!.state.code });
    rpc(sessions[1], 'READY', { ready: true }); rpc(sessions[0], 'START');
    const room = service.roomFor(sessions[0])!, e = room.engine!, debtor = e.getCurrentPlayer();
    const creditor = e.getAllPlayers().find(p => p.id !== debtor.id)!;
    const actor = room.state.members.find(m => m.playerId === debtor.id)!.sessionId!;
    const observer = room.state.members.find(m => m.playerId === creditor.id)!.sessionId!;
    debtor.cash = 500_000; debtor.properties.push(5); e.getTileRuntime(5).ownerId = debtor.id;
    const creditorCash = creditor.cash;
    if (automatic) {
      creditor.properties.push(39); Object.assign(e.getTileRuntime(39), { ownerId: creditor.id, houses: 5 });
      debtor.position = 36; e.diceRoller.enqueueRoll(1, 2);
    } else (e as any).chargePlayerMoney(debtor, 1_200_000, creditor.id, 'RENT');
    room.sample(100_000, true); room.frames = [];
    const request = command(actor, automatic ? 'ROLL' : 'BANKRUPT');
    const result = service.command(actor, request); assert.equal(result.ok, true, result.error);
    const snapshot = room.public(100_000).game!;
    assert.equal(snapshot.players.find(p => p.id === creditor.id)!.cash, creditorCash + (automatic ? 1_500_000 : 1_200_000));
    assert.equal(snapshot.tiles[5].ownerId, null); assert.equal(snapshot.tiles[5].isMortgaged, false);
    assert.equal(snapshot.tiles[5].houses, 0); assert.equal(snapshot.tiles[5].mortgagePrincipal, undefined);
    assert.deepEqual(service.roomFor(observer)!.public(100_000).game, snapshot);
    const events = e.getEventHistory(), mortgage = events.find(ev => ev.type === 'PROPERTY_MORTGAGED')!, bankruptcy = events.find(ev => ev.type === 'BANKRUPT')!;
    assert.ok(mortgage.seq < bankruptcy.seq);
    assert.equal(bankruptcy.data?.amount, automatic ? 1_500_000 : 1_200_000);
    assert.equal(service.command(actor, request).ok, true);
    assert.equal(creditor.cash, creditorCash + (automatic ? 1_500_000 : 1_200_000), 'Retries cannot pay the creditor twice');
    const restored = new RoomService(store, () => 100_000, 0).roomFor(actor)!;
    assert.deepEqual(restored.engine!.getSnapshot(), snapshot, 'Persistence retains both the repayment and released ownership');
  } finally { store.close(); }
}
console.log('✅ Server bankruptcy: automatic/manual liquidation, synchronized repayment/public land, deduplication and recovery');
