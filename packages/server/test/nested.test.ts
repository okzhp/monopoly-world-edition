import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from '../dist/store.js';
import { RoomService } from '../dist/rooms.js';
import type { Command } from '@monopoly/protocol';

let now = 100_000;
const store = new Store(':memory:'), service = new RoomService(store, () => now, 0);
const sessions = Array.from({ length: 4 }, () => store.authenticate().session.id);
const rpc = (who: string, type: string, payload: Record<string, unknown> = {}, extra: Partial<Command> = {}) => {
  const room = service.roomFor(who)!;
  return service.command(who, { id: randomUUID(), seq: store.session(who).seq + 1, roomId: room?.state.id, configRevision: room?.state.configRevision, decisionId: room ? `${room.state.gameId}:${room.state.decisionSerial}` : undefined, type, payload, ...extra });
};
const ok = (result: ReturnType<typeof rpc>) => assert(result.ok, result.error);
const no = (result: ReturnType<typeof rpc>) => assert.equal(result.ok, false);
ok(rpc(sessions[0], 'CREATE', { capacity: 4, team: false }));
let room = service.roomFor(sessions[0])!;
for (const s of sessions.slice(1)) ok(rpc(s, 'JOIN', { code: room.state.code }));
ok(rpc(sessions[0], 'CONFIG', { config: { allowTrading: true, mandatoryAuction: true } }));
for (const s of sessions.slice(1)) ok(rpc(s, 'READY', { ready: true }));
ok(rpc(sessions[0], 'START'));
let engine = room.engine!;
const sender = engine.getCurrentPlayer(), receiver = engine.getAllPlayers().find(p => p.id !== sender.id)!;
const receiverSession = room.state.members.find(m => m.playerId === receiver.id)!.sessionId!;
const senderSession = room.state.members.find(m => m.playerId === sender.id)!.sessionId!;
const bystander = room.state.members.find(m => m.playerId !== sender.id && m.playerId !== receiver.id)!.sessionId!;
sender.properties.push(1); engine.getTileRuntime(1).ownerId = sender.id;
(engine as any).turnPhase = 'ACTIONS_ALLOWED'; room.sample(now, true); room.frames = [];
const total = engine.getAllPlayers().reduce((n, p) => n + p.cash, 0);
ok(rpc(senderSession, 'PROPOSE_TRADE', { receiverId: receiver.id, offeredPropertyIds: [1], requestedPropertyIds: [], offeredCash: 0, requestedCash: 100_000 }));
no(rpc(bystander, 'ACCEPT_TRADE'));
room = service.roomFor(senderSession)!; engine = room.engine!;
ok(rpc(receiverSession, 'COUNTER_TRADE', { offeredPropertyIds: [], requestedPropertyIds: [1], offeredCash: 200_000, requestedCash: 0 }));
assert.equal(room.context()!.playerId, sender.id);
ok(rpc(senderSession, 'ACCEPT_TRADE'));
assert.equal(engine.getTileRuntime(1).ownerId, receiver.id);
assert.equal(engine.getAllPlayers().reduce((n, p) => n + p.cash, 0), total);

engine.startAuction(6); room.sample(now, true); room.frames = [];
const bidder = room.context()!.playerId, bidderSession = room.state.members.find(m => m.playerId === bidder)!.sessionId!;
no(rpc(room.state.members.find(m => m.playerId !== bidder)!.sessionId!, 'BID', { amount: 100_000 }));
room = service.roomFor(senderSession)!; engine = room.engine!;
no(rpc(bidderSession, 'BID', { amount: NaN }));
room = service.roomFor(senderSession)!; engine = room.engine!;
ok(rpc(bidderSession, 'BID', { amount: engine.getAuctionState()!.minIncrement }));
for (let i = 0; i < 8 && engine.getAuctionState(); i++) {
  const actor = room.context()!.playerId, session = room.state.members.find(m => m.playerId === actor)!.sessionId!;
  if (actor === bidder) ok(rpc(session, 'BID', { amount: engine.getAuctionState()!.highestBid + engine.getAuctionState()!.minIncrement }));
  else ok(rpc(session, 'PASS_AUCTION'));
}
assert.equal(engine.getTileRuntime(6).ownerId, bidder);

const debtor = engine.getPlayer(receiver.id)!;
debtor.properties.push(8); engine.getTileRuntime(8).ownerId = debtor.id; debtor.cash = 0;
(engine as any).chargePlayerMoney(debtor, 100_000, 'BANK', 'CARD'); room.sample(now, true); room.frames = [];
assert.equal(room.context()!.playerId, receiver.id); assert.notEqual(engine.getCurrentPlayer().id, receiver.id);
no(rpc(senderSession, 'MORTGAGE', { tileId: 8 }));
room = service.roomFor(senderSession)!; engine = room.engine!;
ok(rpc(receiverSession, 'MORTGAGE', { tileId: 8 })); ok(rpc(receiverSession, 'RESOLVE_DEBT'));
assert.equal(engine.getDebtState(), null);
assert.equal(engine.getTileRuntime(8).isMortgaged, true);

// Server presentation intervals pause the decision clock and reject premature actions.
(service as unknown as { presentationScale: number }).presentationScale = 1;
(engine as any).turnPhase = 'TURN_START'; engine.diceRoller.enqueueRoll(1, 2); room.sample(now, true); room.frames = [];
ok(rpc(senderSession, 'ROLL'));
const end = room.state.notBefore; assert(end > now);
const decision = room.context()!;
now = end - 1; service.tick(); assert.equal(room.state.budgets[decision.key], 15000);
no(rpc(senderSession, 'END')); room = service.roomFor(senderSession)!;
now = end + 1000; service.tick(); assert.equal(room.state.budgets[room.context()!.key], 14000);
store.close();
console.log('✅ Nested authority: trade/counter identities, auction bidder, passive debt owner, invalid amounts and server presentation clock');
