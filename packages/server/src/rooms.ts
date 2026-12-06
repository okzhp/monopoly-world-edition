import { randomInt, randomUUID } from 'node:crypto';
import { MonopolyEngine, MonopolyAI, DEFAULT_GAME_CONFIG, getTile, type EngineSave, type GameConfig, type ActionResult } from '@monopoly/core';
import { presentationDuration, ROOM_DEFAULTS, type Member, type RoomView, type RoomPhase, type SwapRequest, type Decision, type GameFrame, type Command, type Receipt, type RoomPacket, type AutoPlayNotice } from '@monopoly/protocol';
import { Store } from './store.js';
import { roomNickname, validNickname } from './nicknames.js';
import { DEFAULT_BGM_ID, isBgmId, type BgmId } from '@monopoly/protocol';

interface PrivateMember extends Member { sessionId: string | null }
interface RoomSave {
  id: string; code: string; version: number; configRevision: number; phase: RoomPhase; capacity: number; team: boolean;
  hostId: string; members: PrivateMember[]; seats: (string | null)[]; config: GameConfig; swap: SwapRequest | null;
  banned: string[]; gameId: string | null; engine: EngineSave | null; managed: string[];
  decisionSerial: number; contextKey: string; budgets: Record<string, number>; clockAt: number; notBefore: number; lastActive: number;
  autoNoticeIds?: string[];
  emptySince?: number | null;
  bgmId?: BgmId;
}
const RECONNECT_GRACE_MS = 10 * 60 * 1000;
const clone = <T>(data: T): T => structuredClone(data);
function demand(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
const integer = (value: unknown, min: number, max: number): number => { demand(Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max, '数值超出允许范围'); return Number(value); };
const configKeys = new Set(['startingCash', 'turnTimeoutSeconds', 'victoryCondition', 'targetCashGoal', 'maxTurnLimit', 'mandatoryAuction', 'freeParkingPool', 'doubleSalaryOnGo', 'jailRentCollection', 'allowTrading']);
const booleans = ['mandatoryAuction', 'doubleSalaryOnGo', 'jailRentCollection', 'allowTrading'];
function configUpdate(config: GameConfig, input: Record<string, unknown>): GameConfig {
  demand(Object.keys(input).every(key => configKeys.has(key)), '不支持的设置');
  // Accept the retired field in older clients' settings payloads, with the rule disabled for new matches.
  const c = { ...config, ...input, freeParkingPool: false } as GameConfig;
  integer(c.startingCash, 1_000_000, 1_000_000_000); demand(c.startingCash % 10_000 === 0, '金额必须为整数美元');
  demand(Number.isSafeInteger(c.turnTimeoutSeconds) && c.turnTimeoutSeconds >= 0 && c.turnTimeoutSeconds <= 3600, '思考时长需为0～3600的整数秒');
  demand(['LAST_MAN_STANDING', 'TARGET_CASH', 'MAX_TURNS'].includes(c.victoryCondition), '无效的胜利模式');
  if (c.victoryCondition === 'TARGET_CASH') integer(c.targetCashGoal, 1_000_000, 1_000_000_000);
  if (c.victoryCondition === 'MAX_TURNS') integer(c.maxTurnLimit, 1, 500);
  demand(booleans.every(key => typeof c[key as keyof GameConfig] === 'boolean'), '房规必须是开关');
  return c;
}

export class Room {
  engine: MonopolyEngine | null = null;
  frames: GameFrame[] = [];
  autoPlayed: AutoPlayNotice[] = [];
  state: RoomSave;
  constructor(save: RoomSave) {
    this.state = save;
    this.state.bgmId = isBgmId(save.bgmId) ? save.bgmId : DEFAULT_BGM_ID;
    if (save.phase === 'WAITING') this.state.config.freeParkingPool = false;
    if (save.engine) this.attach(MonopolyEngine.restoreState(save.engine));
  }
  attach(engine: MonopolyEngine) {
    this.engine = engine;
    engine.on(event => { this.frames.push({ event: clone(event), snapshot: engine.getSnapshot() }); });
  }
  save(): RoomSave { return { ...clone(this.state), engine: this.engine?.exportState() ?? null }; }
  member(sessionId: string) { return this.state.members.find(p => p.sessionId === sessionId); }
  public(now: number): RoomView {
    const s = this.state, engine = this.engine, game = engine?.getSnapshot() ?? null;
    const permissions: RoomView['permissions'] = {}, rents: RoomView['rents'] = {}, assets: Record<string, number> = {};
    if (engine && game) {
      for (const p of game.players) {
        assets[p.id] = engine.calculateTotalAsset(p); permissions[p.id] = {};
        for (const t of game.tiles) permissions[p.id][t.id] = {
          mortgage: engine.canMortgageProperty(p.id, t.id), redeem: engine.canUnmortgageProperty(p.id, t.id),
          sell: engine.canSellHouse(p.id, t.id), trade: engine.canOfferPropertyForTrade(p.id, t.id),
        };
      }
      for (const tile of game.tiles) rents[tile.id] = engine.calculateRent(tile.id);
    }
    const context = this.context();
    const remaining = context ? s.budgets[context.key] ?? s.config.turnTimeoutSeconds * 1000 : 0;
    const decision: Decision | null = context ? { id: `${s.gameId}:${s.decisionSerial}`, playerId: context.playerId, kind: context.kind, deadline: s.config.turnTimeoutSeconds > 0 ? Math.max(now, s.notBefore) + remaining : null } : null;
    return { id: s.id, code: s.code, version: s.version, configRevision: s.configRevision, phase: s.phase, capacity: s.capacity, team: s.team, hostId: s.hostId,
      members: s.members.map(({ sessionId: _, ...p }) => ({ ...p })), seats: [...s.seats], config: { ...s.config }, bgmId: s.bgmId!, swap: s.swap && { ...s.swap },
      gameId: s.gameId, game, managedIds: [...s.managed], decision, notBefore: s.notBefore, serverNow: now, permissions, rents,
      events: [...(engine?.getEventHistory().slice(-150) ?? [])], assets };
  }
  context(): { key: string; playerId: string; kind: Decision['kind'] } | null {
    const e = this.engine; if (!e || e.isGameOver()) return null;
    const trade = e.getActiveTrade(); if (trade) return { key: `trade:${trade.id}`, playerId: trade.receiverId, kind: 'TRADE' };
    const auction = e.getAuctionState(); if (e.getTurnPhase() === 'AUCTION' && auction) return { key: `auction:${auction.tileId}:${auction.currentBidderId}:${auction.highestBid}`, playerId: auction.currentBidderId, kind: 'AUCTION' };
    const debt = e.getDebtState(); if (e.getTurnPhase() === 'BANKRUPTCY_CLEARING' && debt) return { key: `debt:${debt.debtorId}:${debt.creditorId}:${debt.amount}`, playerId: debt.debtorId, kind: 'DEBT' };
    const turn = [...e.getEventHistory()].reverse().find(ev => ev.type === 'TURN_START')?.seq ?? 0;
    return { key: `turn:${turn}:${e.getCurrentPlayer().id}`, playerId: e.getCurrentPlayer().id, kind: 'TURN' };
  }
  sample(now: number, reset = false) {
    const s = this.state, ctx = this.context();
    if (s.contextKey && s.budgets[s.contextKey] !== undefined) s.budgets[s.contextKey] = Math.max(0, s.budgets[s.contextKey] - Math.max(0, now - Math.max(s.clockAt, s.notBefore)));
    s.clockAt = now;
    if (!ctx) { s.contextKey = ''; return; }
    if (ctx.key !== s.contextKey) { s.contextKey = ctx.key; s.decisionSerial++; }
    if (reset || s.budgets[ctx.key] === undefined) s.budgets[ctx.key] = s.config.turnTimeoutSeconds * 1000;
    if (Object.keys(s.budgets).length > 128) s.budgets = { [ctx.key]: s.budgets[ctx.key] };
  }
}

export class RoomService {
  readonly rooms = new Map<string, Room>();
  onPublish: (room: Room, frames: GameFrame[], autoPlayed: AutoPlayNotice[]) => void = () => {};
  constructor(readonly store: Store, readonly now = () => Date.now(), readonly presentationScale = 1) {
    for (const data of store.loadRooms()) {
      const room = new Room(data as RoomSave), s = room.state;
      const hadOnlineHuman = s.members.some(m => m.kind === 'HUMAN' && m.connected);
      const disconnected = s.members.filter(m => m.kind === 'HUMAN').map(m => m.disconnectedAt ?? s.lastActive);
      s.emptySince ??= hadOnlineHuman ? now() : (disconnected.length ? Math.max(...disconnected) : now());
      for (const member of s.members) if (member.kind === 'HUMAN') {
        if (member.connected || member.disconnectedAt === null) member.disconnectedAt = now();
        member.connected = false; member.readyRevision = null;
      }
      s.clockAt = now(); s.notBefore = now(); s.swap = null;
      this.rooms.set(s.id, room);
      this.closeIfExpired(room, now());
    }
  }
  private closeIfExpired(room: Room, now: number) {
    const s = room.state;
    if (!['PLAYING', 'FINISHED'].includes(s.phase) || s.members.some(m => m.kind === 'HUMAN' && m.connected) || s.emptySince == null || now - s.emptySince < RECONNECT_GRACE_MS) return false;
    const previous = s.phase;
    s.phase = 'CLOSED'; s.version++;
    try { this.checkpoint(room); } catch (error) { s.phase = previous; s.version--; throw error; }
    this.publish(room); return true;
  }
  roomFor(sessionId: string) {
    const room = [...this.rooms.values()].find(r => r.state.phase !== 'CLOSED' && r.member(sessionId));
    return room && !this.closeIfExpired(room, this.now()) ? room : undefined;
  }
  get(id: string) { const room = this.rooms.get(id); demand(room && !this.closeIfExpired(room, this.now()) && room.state.phase !== 'CLOSED', '房间不存在或已关闭'); return room; }
  packet(room: Room, full = true): RoomPacket { return { room: room.public(this.now()), frames: [], full }; }
  checkpoint(room: Room) { this.store.saveRoom(room.state.id, room.save()); }
  publish(room: Room) { const frames = room.frames.splice(0); this.onPublish(room, frames, room.autoPlayed.splice(0)); }
  connect(sessionId: string) {
    const room = this.roomFor(sessionId); if (!room) return;
    // Charge elapsed thinking time if someone was online; only an entirely offline room is frozen.
    if (room.state.members.some(m => m.kind === 'HUMAN' && m.connected)) room.sample(this.now());
    else room.state.clockAt = this.now();
    const member = room.member(sessionId)!; member.connected = true; member.disconnectedAt = null;
    room.state.emptySince = null;
    room.state.version++; this.checkpoint(room); this.publish(room);
  }
  disconnect(sessionId: string) {
    const room = this.roomFor(sessionId); if (!room) return;
    room.sample(this.now());
    const member = room.member(sessionId)!; member.connected = false; member.disconnectedAt = this.now(); member.readyRevision = null;
    room.state.emptySince = room.state.members.some(m => m.kind === 'HUMAN' && m.connected) ? null : (room.state.emptySince ?? this.now());
    if (room.state.swap && [room.state.swap.from, room.state.swap.to].includes(member.id)) room.state.swap = null;
    room.state.version++; this.checkpoint(room); this.publish(room);
  }
  command(sessionId: string, command: Command): Receipt {
    const session = this.store.session(sessionId);
    const fail = (error: string): Receipt => ({ ok: false, error, nextSeq: session.seq + 1, requestId: command?.id ?? '' });
    if (!command || typeof command.id !== 'string' || command.id.length < 8 || command.id.length > 100 || !Number.isSafeInteger(command.seq) || typeof command.type !== 'string') return fail('无效的请求');
    const fingerprint = this.store.hash(JSON.stringify({ type: command.type, roomId: command.roomId, payload: command.payload, decisionId: command.decisionId, configRevision: command.configRevision }));
    const cached = this.store.cached(sessionId, command.id);
    if (cached) return cached.fingerprint === fingerprint ? { ...JSON.parse(cached.data), nextSeq: session.seq + 1 } : fail('请求编号已被其他操作使用');
    if (command.seq !== session.seq + 1) return fail('请求序号已过期，请同步后重试');
    let room: Room | undefined, backup: RoomSave | undefined;
    let receipt: Receipt;
    try {
      if (command.type === 'CREATE') {
        demand(!this.roomFor(sessionId), '请先离开当前房间');
        const p = command.payload ?? {}, capacity = integer(p.capacity, 2, 4), team = p.team === true;
        demand(!team || capacity === 4, '2v2必须四人');
        let code: string; do { code = String(randomInt(100000, 1000000)); } while ([...this.rooms.values()].some(r => r.state.phase !== 'CLOSED' && r.state.code === code));
        const id = randomUUID(), memberId = randomUUID(), now = this.now();
        room = new Room({ id, code, capacity, team, version: 0, configRevision: 1, phase: 'WAITING', hostId: memberId,
          members: [{ id: memberId, number: 1, nickname: roomNickname(p.nickname), kind: 'HUMAN', connected: true, readyRevision: null, playerId: null, disconnectedAt: null, sessionId }],
          seats: Array.from({ length: capacity }, (_, i) => i === 0 ? memberId : null), config: { ...DEFAULT_GAME_CONFIG, ...ROOM_DEFAULTS, playerCount: capacity, gameMode: team ? 'TEAM_2V2' : 'FREE_FOR_ALL' },
          swap: null, banned: [], gameId: null, engine: null, managed: [], decisionSerial: 0, contextKey: '', budgets: {}, clockAt: now, notBefore: 0, lastActive: now, emptySince: null });
        this.rooms.set(id, room);
      } else if (command.type === 'JOIN') {
        demand(!this.roomFor(sessionId), '请先离开当前房间');
        const code = String(command.payload?.code ?? ''); demand(/^\d{6}$/.test(code), '请输入6位房间号');
        room = [...this.rooms.values()].find(r => r.state.code === code && r.state.phase === 'WAITING'); demand(room, '房间不存在或已开局'); backup = room.save();
        demand(!room.state.banned.includes(sessionId), '你已被移出该房间');
        const slots = room.state.seats.flatMap((m, i) => m === null ? [i] : []); demand(slots.length, '房间已满');
        const number = [1, 2, 3, 4].find(n => !room!.state.members.some(m => m.number === n))!, id = randomUUID();
        room.state.members.push({ id, number, nickname: roomNickname(command.payload?.nickname, room.state.members), kind: 'HUMAN', connected: true, readyRevision: null, playerId: null, disconnectedAt: null, sessionId });
        room.state.seats[slots[randomInt(slots.length)]] = id;
        room.state.emptySince = null;
      } else {
        demand(command.roomId, '缺少房间标识'); room = this.get(command.roomId); backup = room.save();
        const member = room.member(sessionId); demand(member && member.connected, '你不在该房间或连接已失效');
        this.apply(room, member, command);
      }
      room.state.version++; room.state.lastActive = this.now();
      receipt = { ok: true, nextSeq: command.seq + 1, roomId: room.state.id, requestId: command.id };
      this.store.commit(sessionId, command.seq, command.id, fingerprint, receipt, () => this.checkpoint(room!));
    } catch (error) {
      if (room && backup) { room = new Room(backup); this.rooms.set(room.state.id, room); }
      else if (room && command.type === 'CREATE') this.rooms.delete(room.state.id);
      receipt = { ok: false, error: error instanceof Error ? error.message : '操作失败', nextSeq: command.seq + 1, requestId: command.id };
      this.store.commit(sessionId, command.seq, command.id, fingerprint, receipt, () => {});
    }
    if (receipt.ok && room) this.publish(room);
    return receipt;
  }
  private apply(room: Room, member: PrivateMember, cmd: Command) {
    const s = room.state, p = cmd.payload ?? {}, host = s.hostId === member.id, waiting = s.phase === 'WAITING';
    const mustHost = () => demand(host, '只有房主可以执行此操作');
    if (cmd.type === 'LEAVE') {
      if (waiting || s.phase === 'FINISHED') this.remove(room, member.id); else {
        room.sample(this.now());
        member.connected = false; member.disconnectedAt = this.now(); member.sessionId = null;
        if (member.playerId && !s.managed.includes(member.playerId)) s.managed.push(member.playerId);
        if (host) s.hostId = s.members.find(m => m.id !== member.id && m.kind === 'HUMAN' && m.connected)?.id ?? s.hostId;
        s.emptySince = s.members.some(m => m.kind === 'HUMAN' && m.connected) ? null : (s.emptySince ?? this.now());
        if (!s.members.some(m => m.kind === 'HUMAN' && m.sessionId)) s.phase = 'CLOSED';
      }
      return;
    }
    if (cmd.type === 'RETURN_LOBBY') {
      mustHost(); demand(s.phase === 'FINISHED', '对局尚未结束'); s.phase = 'WAITING'; s.gameId = null; room.engine = null; s.managed = []; s.swap = null;
      s.config.freeParkingPool = false;
      s.members.forEach(m => { m.playerId = null; m.readyRevision = m.kind === 'AI' ? s.configRevision : null; }); return;
    }
    if (cmd.type === 'SET_BGM') {
      mustHost();
      demand(waiting || s.phase === 'PLAYING', '当前不能更换房间BGM');
      demand(isBgmId(p.bgmId), '请选择列表中的BGM');
      s.bgmId = p.bgmId;
      return;
    }
    if (waiting) {
      switch (cmd.type) {
        case 'CONFIG': {
          mustHost(); demand(p.config && typeof p.config === 'object' && !Array.isArray(p.config), '缺少游戏设置');
          const bgmId = p.bgmId ?? s.bgmId;
          demand(isBgmId(bgmId), '请选择列表中的BGM');
          const config = configUpdate(s.config, p.config as Record<string, unknown>);
          if (JSON.stringify(config) !== JSON.stringify(s.config)) {
            s.config = config; s.configRevision++; s.swap = null;
            s.members.forEach(m => { if (m.kind === 'AI' || m.readyRevision !== null) m.readyRevision = s.configRevision; });
          }
          s.bgmId = bgmId;
          return;
        }
        case 'READY': demand(!host, '房主通过开始游戏确认准备'); demand(cmd.configRevision === s.configRevision, '设置已变更，请查看最新设置后重新准备'); demand(typeof p.ready === 'boolean', '缺少准备状态'); demand(!s.swap, '请先处理换位请求'); member.readyRevision = p.ready ? s.configRevision : null; return;
        case 'NICKNAME': {
          const name = validNickname(p.nickname);
          demand(name, '昵称需要1至12个可见字符'); member.nickname = name; return;
        }
        case 'ADD_AI': {
          mustHost(); const seat = integer(p.seat, 0, s.capacity - 1); demand(s.seats[seat] === null, '该席位已被占用');
          const number = [1, 2, 3, 4].find(n => !s.members.some(m => m.number === n))!, id = randomUUID();
          s.members.push({ id, number, nickname: roomNickname(undefined, s.members), kind: 'AI', connected: true, readyRevision: s.configRevision, playerId: null, disconnectedAt: null, sessionId: null }); s.seats[seat] = id; return;
        }
        case 'REMOVE': {
          mustHost(); const target = s.members.find(m => m.id === p.memberId); demand(target && target.id !== s.hostId, '不能移除房主');
          if (target.sessionId) s.banned.push(target.sessionId); this.remove(room, target.id); return;
        }
        case 'SWAP': {
          demand(!s.swap, '已有换位请求待处理'); const toSeat = integer(p.seat, 0, s.capacity - 1), fromSeat = s.seats.indexOf(member.id);
          demand(fromSeat !== toSeat, '你已在该席位'); const target = s.members.find(m => m.id === s.seats[toSeat]);
          if (!target || target.kind === 'AI') this.exchange(room, fromSeat, toSeat);
          else { demand(target.connected, '对方已离线'); s.swap = { id: randomUUID(), from: member.id, to: target.id, fromSeat, toSeat, expiresAt: this.now() + 30_000 }; }
          return;
        }
        case 'SWAP_REPLY': {
          const request = s.swap; demand(request && request.id === p.requestId && request.expiresAt > this.now(), '换位请求已失效');
          demand(member.id === request.to || (member.id === request.from && p.accept === false), '无权处理该换位请求');
          if (p.accept === true) { demand(member.id === request.to && s.seats[request.fromSeat] === request.from && s.seats[request.toSeat] === request.to, '席位已变化'); this.exchange(room, request.fromSeat, request.toSeat); }
          else s.swap = null; return;
        }
        case 'START': {
          mustHost(); demand(cmd.configRevision === s.configRevision, '设置已变更，请同步后重试'); demand(!s.swap, '请先处理换位请求');
          demand(s.seats.every(Boolean), '请等待所有席位加入玩家或电脑'); demand(s.members.every(m => m.kind === 'AI' || (m.connected && (m.id === s.hostId || m.readyRevision === s.configRevision))), '仍有玩家离线或尚未准备');
          const colors = ['#ef4444', '#3b82f6', '#43a047', '#fb8c00'];
          const players = s.seats.map((id, seat) => { const m = s.members.find(v => v.id === id)!; m.playerId = `p${m.number}`; return { id: m.playerId, name: m.nickname, isAI: m.kind === 'AI', color: colors[m.number - 1], teamId: s.team ? (seat % 2 === 0 ? 'A' as const : 'B' as const) : undefined }; });
          s.gameId = randomUUID(); s.phase = 'PLAYING'; s.emptySince = null; s.managed = players.filter(p => p.isAI).map(p => p.id);
          room.attach(new MonopolyEngine(players, s.config)); room.engine!.start(); this.afterGameAction(room); return;
        }
        default: throw new Error('不支持的房间操作');
      }
    }
    // Game actions are an explicit allowlist, never arbitrary engine method calls.
    demand(s.phase === 'PLAYING' && room.engine && member.playerId, '当前没有进行中的对局');
    const e = room.engine, actor = member.playerId;
    if (cmd.type === 'MANAGED') {
      demand(member.kind === 'HUMAN' && typeof p.enabled === 'boolean', '无效的托管操作');
      s.managed = s.managed.filter(id => id !== actor); if (p.enabled) s.managed.push(actor);
      else if (room.context()?.playerId === actor) { room.sample(this.now(), true); s.decisionSerial++; }
      return;
    }
    room.sample(this.now());
    demand(this.now() >= s.notBefore, '请等待移动与结算动画完成');
    demand(cmd.decisionId === `${s.gameId}:${s.decisionSerial}`, '决策已变化，请同步后重试');
    demand(!s.managed.includes(actor), '请先取消本人托管');
    const context = room.context(); demand(context, '当前没有待处理决策');
    if (cmd.type === 'CANCEL_TRADE') demand(e.getActiveTrade()?.senderId === actor, '只有发起方可以撤回交易');
    else demand(context.playerId === actor, '当前不由你操作');
    let result: ActionResult | boolean | void = undefined;
    const tile = () => integer(p.tileId, 0, 39);
    const tradeData = () => {
      const ids = (value: unknown) => { demand(Array.isArray(value) && value.length <= 28 && new Set(value).size === value.length, '无效的交易地产'); return value.map(n => integer(n, 0, 39)); };
      return { offeredPropertyIds: ids(p.offeredPropertyIds), requestedPropertyIds: ids(p.requestedPropertyIds), offeredCash: integer(p.offeredCash, 0, 1_000_000_000_000), requestedCash: integer(p.requestedCash, 0, 1_000_000_000_000) };
    };
    switch (cmd.type) {
      case 'ROLL': demand(context.kind === 'TURN', '当前不能投骰'); e.rollDice(); break;
      case 'BUY': demand(context.kind === 'TURN', '当前不能购买'); result = e.buyProperty(); break;
      case 'PASS': demand(context.kind === 'TURN' && e.getTurnPhase() === 'AWAITING_BUY_DECISION', '当前无需放弃购买'); e.passProperty(); break;
      case 'END': demand(context.kind === 'TURN' && e.getTurnPhase() === 'ACTIONS_ALLOWED', '当前不能结束回合'); e.endTurn(); break;
      case 'BAIL': demand(context.kind === 'TURN', '当前不能保释'); result = e.payBail(); break;
      case 'JAIL_CARD': demand(context.kind === 'TURN', '当前不能使用出狱卡'); result = e.useGetOutOfJailCard(); break;
      case 'MORTGAGE': demand(['TURN', 'DEBT'].includes(context.kind), '当前不能抵押'); result = e.mortgageProperty(tile()); break;
      case 'REDEEM': demand(context.kind === 'TURN', '当前不能赎回'); result = e.unmortgageProperty(tile()); break;
      case 'SELL': demand(['TURN', 'DEBT'].includes(context.kind), '当前不能拆房'); result = e.sellHouse(tile()); break;
      case 'RESOLVE_DEBT': demand(context.kind === 'DEBT', '当前没有债务'); result = e.resolveDebt(); break;
      case 'BANKRUPT': demand(context.kind === 'DEBT', '当前没有债务'); result = e.bankrupt(); break;
      case 'SURRENDER': demand(['TURN', 'DEBT'].includes(context.kind), '请先完成当前交易或拍卖'); result = e.surrender(actor); break;
      case 'BID': demand(context.kind === 'AUCTION', '当前没有拍卖'); result = e.bidAuction(integer(p.amount, 1, 1_000_000_000_000)); break;
      case 'PASS_AUCTION': demand(context.kind === 'AUCTION', '当前没有拍卖'); result = e.passAuction(); break;
      case 'PROPOSE_TRADE': demand(context.kind === 'TURN' && typeof p.receiverId === 'string', '当前不能发起交易'); result = e.proposeTrade({ ...tradeData(), receiverId: p.receiverId }); break;
      case 'ACCEPT_TRADE': demand(context.kind === 'TRADE', '当前没有交易'); result = e.acceptTrade(actor); break;
      case 'REJECT_TRADE': demand(context.kind === 'TRADE', '当前没有交易'); result = e.rejectTrade(actor); break;
      case 'COUNTER_TRADE': demand(context.kind === 'TRADE', '当前没有交易'); result = e.counterTrade(actor, tradeData()); break;
      case 'CANCEL_TRADE': result = e.cancelTrade(actor); break;
      default: throw new Error('不支持的游戏操作');
    }
    demand(result !== false && (typeof result !== 'object' || result.success), result && typeof result === 'object' ? result.message : '操作失败');
    if (cmd.type === 'MORTGAGE' || cmd.type === 'SELL') {
      let debt = e.getDebtState();
      while (debt && e.getPlayer(debt.debtorId)!.cash >= debt.amount) {
        if (!e.resolveDebt().success) break;
        debt = e.getDebtState();
      }
    }
    this.afterGameAction(room);
  }
  private remove(room: Room, id: string) {
    const s = room.state; s.members = s.members.filter(m => m.id !== id); s.seats = s.seats.map(m => m === id ? null : m);
    if (s.swap && [s.swap.from, s.swap.to].includes(id)) s.swap = null;
    if (s.hostId === id) { const next = s.members.find(m => m.kind === 'HUMAN' && m.connected); if (next) s.hostId = next.id; else s.phase = 'CLOSED'; }
  }
  private exchange(room: Room, from: number, to: number) {
    const s = room.state, ids = [s.seats[from], s.seats[to]];
    [s.seats[from], s.seats[to]] = [s.seats[to], s.seats[from]];
    for (const m of s.members) if (m.kind === 'HUMAN' && ids.includes(m.id)) m.readyRevision = null;
    s.swap = null;
  }
  private afterGameAction(room: Room) {
    const s = room.state, now = this.now(); room.sample(now, true); s.decisionSerial++;
    // All clients get the same presentation gate; a slow or disconnected browser cannot hold the room.
    const duration = room.frames.reduce((sum, frame) => sum + presentationDuration(frame.event, frame.snapshot.players), 0);
    s.notBefore = now + Math.ceil(duration * this.presentationScale);
    if (room.engine!.isGameOver()) s.phase = 'FINISHED';
  }
  private takeOver(room: Room, playerId: string, reason: AutoPlayNotice['reason']) {
    room.state.managed.push(playerId);
    const turn = [...room.engine!.getEventHistory()].reverse().find(e => e.type === 'TURN_START')?.seq ?? 0;
    const id = `${room.state.gameId}:${turn}:${playerId}`, seen = room.state.autoNoticeIds ??= [];
    if (!seen.includes(id)) { seen.push(id); room.state.autoNoticeIds = seen.slice(-128); room.autoPlayed.push({ id, playerId, reason }); }
  }
  tick() {
    const now = this.now();
    for (const room of this.rooms.values()) {
      const s = room.state; if (s.phase === 'CLOSED') continue;
      const backup = room.save();
      try {
      if (this.closeIfExpired(room, now)) continue;
      let changed = false;
      const host = s.members.find(m => m.id === s.hostId);
      if (s.phase !== 'WAITING' && host && !host.connected && host.disconnectedAt !== null && now - host.disconnectedAt >= 30_000) {
        const next = s.members.find(m => m.kind === 'HUMAN' && m.connected);
        if (next) { s.hostId = next.id; changed = true; }
      }
      if (s.swap && s.swap.expiresAt <= now) { s.swap = null; changed = true; }
      if (s.phase === 'WAITING') {
        for (const m of [...s.members]) if (m.kind === 'HUMAN' && !m.connected && m.disconnectedAt !== null && now - m.disconnectedAt >= 30_000) { this.remove(room, m.id); changed = true; }
      } else if (s.phase === 'PLAYING' && room.engine) {
        if (!s.members.some(m => m.kind === 'HUMAN' && m.connected)) {
          s.clockAt = now;
          continue;
        }
        room.sample(now);
        for (const m of s.members) if (m.kind === 'HUMAN' && !m.connected && m.playerId && m.disconnectedAt !== null && now - m.disconnectedAt >= 30_000 && !s.managed.includes(m.playerId)) { this.takeOver(room, m.playerId, 'OFFLINE'); changed = true; }
        const context = room.context();
        if (context && now >= s.notBefore) {
          if (s.config.turnTimeoutSeconds > 0 && s.budgets[context.key] <= 0 && !s.managed.includes(context.playerId)) { this.takeOver(room, context.playerId, 'TIMEOUT'); changed = true; }
          if (s.managed.includes(context.playerId)) {
            if (MonopolyAI.executeStep(room.engine, new Set(s.managed))) { this.afterGameAction(room); s.notBefore = Math.max(s.notBefore, now + 500 * this.presentationScale); changed = true; }
          }
        }
      }
      if (changed) { s.version++; this.checkpoint(room); this.publish(room); }
      } catch (error) {
        // AI decisions have the same persist-before-publish guarantee as human commands.
        this.rooms.set(s.id, new Room(backup));
        throw error;
      }
    }
  }
}
