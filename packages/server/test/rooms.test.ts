import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { MonopolyEngine } from '@monopoly/core';
import type { Command, Receipt, RoomPacket } from '@monopoly/protocol';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';
import { startServer } from '../dist/index.js';

let time = 1_000_000;
const store = new Store(':memory:'), service = new RoomService(store, () => time, 0);
const sessions = Array.from({ length: 8 }, () => store.authenticate().session.id);
const rpc = (session: string, type: string, payload: Record<string, unknown> = {}, extra: Partial<Command> = {}) => {
  const room = service.roomFor(session);
  return service.command(session, { id: randomUUID(), seq: store.session(session).seq + 1, type, payload, roomId: room?.state.id, configRevision: room?.state.configRevision, decisionId: room ? `${room.state.gameId}:${room.state.decisionSerial}` : undefined, ...extra });
};
const ok = (r: Receipt) => { assert.equal(r.ok, true, r.error); return r; };
const no = (r: Receipt, text?: RegExp) => { assert.equal(r.ok, false); if (text) assert.match(r.error!, text); };

// Waiting room authority, versioned readiness, random seats and all swap cases.
ok(rpc(sessions[0], 'CREATE', { capacity: 4, team: true }));
let room = service.roomFor(sessions[0])!;
assert.equal(room.engine, null); assert.equal(room.state.config.startingCash, 8_000_000);
assert.equal(room.state.config.turnTimeoutSeconds,18,'New online rooms default to 18 seconds');
ok(rpc(sessions[0], 'CONFIG', { config: { freeParkingPool: true } }));
assert.equal(room.state.config.freeParkingPool, false, 'Legacy clients cannot enable the retired pool for new matches');
for (const seconds of [0,1,23,3600]) {
  ok(rpc(sessions[0],'CONFIG',{config:{turnTimeoutSeconds:seconds}}));
  assert.equal(service.roomFor(sessions[0])!.state.config.turnTimeoutSeconds,seconds);
}
for (const seconds of [-1,1.5,3601,'20',null]) no(rpc(sessions[0],'CONFIG',{config:{turnTimeoutSeconds:seconds}}),/思考时长/);
ok(rpc(sessions[0],'CONFIG',{config:{turnTimeoutSeconds:20}}));
room=service.roomFor(sessions[0])!;
for (const s of sessions.slice(1, 4)) ok(rpc(s, 'JOIN', { code: room.state.code }));
assert.equal(new Set(room.state.seats).size, 4);
no(rpc(sessions[4], 'JOIN', { code: room.state.code }), /已满/);
no(rpc(sessions[1], 'CONFIG', { config: { allowTrading: true } }), /房主/);
room = service.roomFor(sessions[0])!;
no(rpc(sessions[1], 'REMOVE', { memberId: room.member(sessions[0])!.id }), /房主/);
room = service.roomFor(sessions[0])!;
for (const s of sessions.slice(1, 4)) ok(rpc(s, 'READY', { ready: true }));
const revision = room.state.configRevision;
ok(rpc(sessions[0], 'CONFIG', { config: { maxTurnLimit: 2, victoryCondition: 'MAX_TURNS', allowTrading: true } }));
assert(room.state.members.filter(m => m.kind === 'HUMAN' && m.id !== room.state.hostId).every(m => m.readyRevision === room.state.configRevision), '修改设置后保留其他成员的准备状态');
no(rpc(sessions[1], 'READY', { ready: true }, { configRevision: revision }), /变更/);
room = service.roomFor(sessions[0])!;
const hostMember = room.member(sessions[0])!, second = room.member(sessions[1])!;
ok(rpc(sessions[1], 'NICKNAME', { nickname: '海风' }));
ok(rpc(sessions[1], 'SWAP', { seat: room.state.seats.indexOf(hostMember.id) }));
assert.equal(room.state.swap?.from, second.id);
no(rpc(sessions[2], 'SWAP_REPLY', { requestId: room.state.swap!.id, accept: true }), /无权/);
room = service.roomFor(sessions[0])!;
ok(rpc(sessions[0], 'SWAP_REPLY', { requestId: room.state.swap!.id, accept: true }));
assert.equal(room.state.seats[0], second.id);
assert.equal(room.member(sessions[1])!.nickname, '海风');
for (const s of sessions.slice(1, 4)) ok(rpc(s, 'READY', { ready: true }));
ok(rpc(sessions[0], 'START'));
assert.equal(room.state.phase, 'PLAYING');
assert.equal(room.engine!.getCurrentPlayer().id, room.member(sessions[1])!.playerId);
for (const [index, id] of room.state.seats.entries()) assert.equal(room.engine!.getPlayer(room.state.members.find(m => m.id === id)!.playerId!)!.teamId, index % 2 ? 'B' : 'A');
const exposed = JSON.stringify(room.public(time));
assert(!exposed.includes('sessionId')); assert(!exposed.includes('chanceDrawPile')); assert(!exposed.includes('pendingMove'));
no(rpc(sessions[0], 'ADD_AI', { seat: 0 })); room = service.roomFor(sessions[0])!;

// Server decides the dice. A duplicate request cannot roll twice, including after a restart.
room.engine!.diceRoller.enqueueRoll(1, 2);
const beforeDecision = `${room.state.gameId}:${room.state.decisionSerial}`;
const roll: Command = { id: randomUUID(), seq: store.session(sessions[1]).seq + 1, type: 'ROLL', roomId: room.state.id, decisionId: beforeDecision, payload: { die1: 6, die2: 6 } };
ok(service.command(sessions[1], roll));
assert.equal(room.engine!.getLastRoll()!.total, 3);
const snapshot = room.engine!.getSnapshot();
ok(service.command(sessions[1], roll)); assert.deepEqual(room.engine!.getSnapshot(), snapshot);
no(rpc(sessions[1], 'END', {}, { decisionId: beforeDecision }), /变化/);
room = service.roomFor(sessions[0])!;
const restoredService = new RoomService(store, () => time, 0), restoredRoom = restoredService.rooms.get(room.state.id)!;
assert.deepEqual(restoredRoom.engine!.getSnapshot(), room.engine!.getSnapshot());
assert.deepEqual(restoredRoom.engine!.cardDeck.exportState(), room.engine!.cardDeck.exportState());
ok(restoredService.command(sessions[1], roll));
assert.deepEqual(restoredRoom.engine!.getSnapshot(), snapshot);
assert(restoredRoom.state.members.every(m => m.kind === 'AI' || !m.connected));

// Remove/replace never reuses authentication identity; AI pieces auto-ready.
ok(rpc(sessions[4], 'CREATE', { capacity: 2, team: false }));
let small = service.roomFor(sessions[4])!;
ok(rpc(sessions[5], 'JOIN', { code: small.state.code }));
const removed = small.member(sessions[5])!;
ok(rpc(sessions[4], 'REMOVE', { memberId: removed.id }));
no(rpc(sessions[5], 'JOIN', { code: small.state.code }), /移出/);
small = service.roomFor(sessions[4])!;
ok(rpc(sessions[4], 'ADD_AI', { seat: 1 }));
const ai = small.state.members.find(m => m.kind === 'AI')!;
assert.notEqual(ai.id, removed.id); assert.equal(ai.number, removed.number);
ok(rpc(sessions[4], 'REMOVE', { memberId: ai.id }));
ok(rpc(sessions[6], 'JOIN', { code: small.state.code }));
service.disconnect(sessions[4]); time += 30_001; service.tick();
assert.equal(service.roomFor(sessions[6])!.state.hostId, service.roomFor(sessions[6])!.member(sessions[6])!.id);

// Timeout uses shared AI without changing a human's original type, including unlimited offline games.
room = service.roomFor(sessions[0])!;
const actor = room.context()!.playerId, actorMember = room.state.members.find(m => m.playerId === actor)!;
time += room.state.config.turnTimeoutSeconds*1000+1; service.tick();
assert(room.state.managed.includes(actor)); assert.equal(room.engine!.getPlayer(actor)!.isAI, false);
ok(rpc(actorMember.sessionId!, 'MANAGED', { enabled: false }));
assert(!room.state.managed.includes(actor));
time += 500; service.tick(); assert(!room.state.managed.includes(actor), '取消托管后必须给人类新的思考预算');
for (const m of room.state.members) ok(rpc(m.sessionId!, 'MANAGED', { enabled: true }));
for (let i = 0; i < 5000 && room.state.phase === 'PLAYING'; i++) { time += 100; service.tick(); }
assert.equal(room.state.phase, 'FINISHED');
ok(rpc(sessions[0], 'RETURN_LOBBY')); assert.equal(room.engine, null); assert.equal(room.state.phase, 'WAITING');

// Private engine saves retain a held jail card and resume pending debt/movement.
{
  const e = new MonopolyEngine([{ id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }]); e.start();
  const card = { id: 'chance_jail_free', deck: 'CHANCE', title: '出狱许可证',
    description: '免费出狱', action: 'GET_OUT_OF_JAIL_FREE' };
  (e as any).executeCardAction(e.getCurrentPlayer(), card, 7);
  e.getCurrentPlayer().properties.push(1); e.getTileRuntime(1).ownerId = 'p1'; e.getCurrentPlayer().cash = 0;
  (e as any).chargePlayerMoney(e.getCurrentPlayer(), 100_000, 'BANK', 'BAIL');
  (e as any).pendingMoveAfterDebtClear = { playerId: 'p1', steps: 3, diceSum: 3 };
  const legacy = e.exportState();
  delete legacy.cards.version;
  delete legacy.snapshot.startedAt;
  const next = MonopolyEngine.restoreState(legacy);
  assert.deepEqual(next.getSnapshot(), e.getSnapshot());
  assert.equal(next.cardDeck.exportState().version, 3);
  assert.equal(next.cardDeck.getDeckStatus().chanceRemaining, 23);
  assert.equal(next.cardDeck.getDeckStatus().chestRemaining, 27);
  const roundTrip = MonopolyEngine.restoreState(next.exportState());
  assert.deepEqual(roundTrip.getSnapshot(), next.getSnapshot());
  assert.deepEqual(roundTrip.cardDeck.exportState(), next.cardDeck.exportState());
  const previous = next.exportState();
  const added = ['CHANCE_pay_players_4', 'CHANCE_collect_players_4'];
  previous.cards.version = 2;
  previous.cards.chance = previous.cards.chance.filter(id => !added.includes(id));
  previous.cards.remaining.CHANCE = 5;
  const migrated = MonopolyEngine.restoreState(previous).cardDeck;
  assert.deepEqual(migrated.exportState().chance, [...previous.cards.chance, ...added]);
  assert.equal(migrated.getDeckStatus().chanceRemaining, 5);
  for (const id of previous.cards.chance.slice(0, 5)) {
    const card = migrated.drawCard('CHANCE');
    assert.equal(card.id, id);
    migrated.returnCard(card);
  }
  assert.equal(migrated.getDeckStatus().chanceRemaining, 0);
  assert.equal(next.getCurrentPlayer().heldJailCards!.length, 1);
  assert.equal(next.mortgageProperty(1).success, true); assert.equal(next.resolveDebt().success, true);
  assert.equal(next.getPlayer('p1')!.position, 3);
}
// Reconnecting while others are online cannot replenish the clock; all-offline time is frozen.
{
  const db = new Store(':memory:'); let now = 10_000;
  const lobby = new RoomService(db, () => now, 0), owner = db.authenticate().session.id;
  const command = (type: string, payload: Record<string, unknown> = {}) => {
    const r = lobby.roomFor(owner);
    return lobby.command(owner, { id: randomUUID(), seq: db.session(owner).seq + 1, type, payload, roomId: r?.state.id, configRevision: r?.state.configRevision });
  };
  ok(command('CREATE', { capacity: 2 })); ok(command('ADD_AI', { seat: 1 })); ok(command('START'));
  let r = lobby.roomFor(owner)!; const key = r.context()!.key;
  const initialBudget=r.state.config.turnTimeoutSeconds*1000;
  now += 57; lobby.connect(owner); assert.equal(r.state.budgets[key], initialBudget-57);
  now += 43; lobby.disconnect(owner); assert.equal(r.state.budgets[key], initialBudget-100);
  now += 60_000; lobby.tick(); lobby.connect(owner); assert.equal(r.state.budgets[key], initialBudget-100);
  const notices: unknown[] = []; lobby.onPublish = (_, __, auto) => notices.push(...auto);
  const before = r.engine!.getSnapshot(), persist = db.saveRoom.bind(db);
  db.saveRoom = () => { throw new Error('模拟磁盘写入失败'); };
  now += initialBudget-99; assert.throws(() => lobby.tick(), /磁盘/);
  r = lobby.roomFor(owner)!; assert.deepEqual(r.engine!.getSnapshot(), before); assert.equal(notices.length, 0);
  assert(!r.state.managed.includes(r.member(owner)!.playerId!));
  db.saveRoom = persist; lobby.tick();
  assert.equal(notices.length, 1); assert.equal((notices[0] as { reason: string }).reason, 'TIMEOUT');
  assert.equal(r.engine!.getPlayer(r.member(owner)!.playerId!)!.isAI, false);
  assert.equal(lobby.packet(r).autoPlayed, undefined, '重连不应重播托管提示');
  db.close();
}
store.close();
console.log('✅ Room service: authority/readiness/seats/swaps/AI/deduplication/persistence/timeouts/complete 2v2 game');

// Actual Socket.IO transport: concurrent joins, independent clients and reconnect to same seat.
const database = resolve(`../../tmp/phase5-${randomUUID()}.sqlite`);
let server = await startServer({ port: 0, host: '127.0.0.1', db: database, presentationScale: 0 });
const clients: Socket[] = [];
const wait = async (check: () => unknown) => { for (let i = 0; i < 300; i++) { if (check()) return; await new Promise(r => setTimeout(r, 10)); } throw new Error('等待网络状态超时'); };
async function client(token?: string) {
  const socket = io(`http://127.0.0.1:${server.port}`, { autoConnect: false, transports: ['websocket'], reconnection: false, auth: token ? { token } : {} }); clients.push(socket);
  const state = { token: token ?? '', seq: 1, packet: null as RoomPacket | null, memberId: '' };
  socket.on('room', (p: RoomPacket) => state.packet = p); socket.on('identity', (v: { memberId: string }) => state.memberId = v.memberId);
  const initialized = new Promise<void>((done, reject) => { socket.once('session', info => { state.token = info.token ?? state.token; state.seq = info.nextSeq; done(); }); socket.once('connect_error', reject); });
  socket.connect(); await initialized;
  const command = async (type: string, payload: Record<string, unknown> = {}) => {
    const packet = state.packet;
    const message = { id: randomUUID(), seq: state.seq, type, payload, roomId: packet?.room.id, configRevision: packet?.room.configRevision, decisionId: packet?.room.decision?.id };
    const result: Receipt = await socket.timeout(3000).emitWithAck('command', message); state.seq = result.nextSeq; return result;
  };
  return { socket, state, command };
}
try {
  const c = await Promise.all(Array.from({ length: 4 }, () => client()));
  ok(await c[0].command('CREATE', { capacity: 3, team: false })); await wait(() => c[0].state.packet);
  const code = c[0].state.packet!.room.code;
  const joined = await Promise.all(c.slice(1).map(v => v.command('JOIN', { code })));
  assert.equal(joined.filter(r => r.ok).length, 2); assert.equal(joined.filter(r => !r.ok).length, 1);
  await wait(() => c[0].state.packet!.room.members.length === 3);
  const joinedClient = c.slice(1).find(v => v.state.packet)!;
  const id = joinedClient.state.memberId, token = joinedClient.state.token;
  joinedClient.socket.disconnect();
  const reconnected = await client(token); await wait(() => reconnected.state.packet);
  assert.equal(reconnected.state.memberId, id); assert.equal(reconnected.state.packet!.full, true);
  assert.equal(reconnected.state.packet!.room.members.length, 3);
  assert(!JSON.stringify(reconnected.state.packet).includes('tokenHash'));
  const everyone = [c[0], ...c.slice(1).filter(v => v.state.packet && v !== joinedClient), reconnected];
  for (const entry of everyone.slice(1)) ok(await entry.command('READY', { ready: true }));
  await wait(() => c[0].state.packet!.room.members.every(m => m.id === c[0].state.memberId || m.readyRevision === c[0].state.packet!.room.configRevision));
  ok(await c[0].command('START')); await wait(() => everyone.every(v => v.state.packet?.room.game));
  for (const entry of everyone) assert.deepEqual(entry.state.packet!.room.game, c[0].state.packet!.room.game);
  const oldSnapshot = c[0].state.packet!.room.game!;
  const firstPlayer = oldSnapshot.currentPlayerId;
  const currentSession = everyone.find(v => v.state.packet!.room.members.find(m => m.id === v.state.memberId)!.playerId === firstPlayer)!;
  const another = everyone.find(v => v !== currentSession)!;
  no(await another.command('ROLL'), /不由你/);
  await wait(() => currentSession.state.packet!.room.decision?.id === c[0].state.packet!.room.decision?.id);
  ok(await currentSession.command('ROLL'));
  await wait(() => everyone.every(v => v.state.packet!.room.game!.lastRoll));
  for (const entry of everyone) assert.deepEqual(entry.state.packet!.room.game, currentSession.state.packet!.room.game);
  const health = await fetch(`http://127.0.0.1:${server.port}/api/health`); assert.equal(health.status, 200);
  const oldRoom = [...server.service.rooms.values()][0];
  const persisted = oldRoom.engine!.exportState(), reconnectToken = currentSession.state.token, persistedMemberId = currentSession.state.memberId;
  await server.close();
  server = await startServer({ port: 0, host: '127.0.0.1', db: database, presentationScale: 0 });
  const afterRestart = await client(reconnectToken); await wait(() => afterRestart.state.packet?.room.game);
  assert.equal(afterRestart.state.memberId, persistedMemberId);
  assert.deepEqual(afterRestart.state.packet!.room.game, persisted.snapshot);
  assert.deepEqual([...server.service.rooms.values()][0].engine!.cardDeck.exportState(), persisted.cards);
  console.log('✅ Real sockets: simultaneous final-seat joins, synchronized game, wrong-player rejection, full reconnect and health endpoint');
  console.log('✅ Server restart: SQLite session identity, complete game, deck order and reconnect restored');
} finally {
  for (const socket of clients) socket.disconnect(); await server.close();
  for (const suffix of ['', '-wal', '-shm']) { try { unlinkSync(database + suffix); } catch {} }
}
