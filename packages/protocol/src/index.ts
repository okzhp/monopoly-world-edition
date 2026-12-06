import type { ActionResult, GameConfig, GameEvent, GameStateSnapshot, RentCalculation } from '@monopoly/core';
import type { BgmId } from './music.js';
export { BGM_TRACKS, DEFAULT_BGM_ID, isBgmId, getBgmTrack, type BgmId } from './music.js';
export type RoomPhase = 'WAITING' | 'PLAYING' | 'FINISHED' | 'CLOSED';
export interface Member {
  id: string; number: number; nickname: string; kind: 'HUMAN' | 'AI'; connected: boolean;
  readyRevision: number | null; playerId: string | null; disconnectedAt: number | null;
}
export interface SwapRequest { id: string; from: string; to: string; fromSeat: number; toSeat: number; expiresAt: number }
export interface Command { id: string; seq: number; roomId?: string; type: string; payload?: Record<string, unknown>; decisionId?: string; configRevision?: number }
export interface Receipt { ok: boolean; error?: string; nextSeq: number; roomId?: string; requestId: string }
export interface Decision { id: string; playerId: string; kind: 'TURN' | 'AUCTION' | 'TRADE' | 'DEBT'; deadline: number | null }
export interface GameFrame { event: GameEvent; snapshot: GameStateSnapshot }
export interface TilePermissions { mortgage: ActionResult; redeem: ActionResult; sell: ActionResult; trade: ActionResult }
export interface RoomView {
  id: string; code: string; version: number; configRevision: number; phase: RoomPhase; capacity: number; team: boolean;
  hostId: string; members: Member[]; seats: (string | null)[]; config: GameConfig; bgmId: BgmId; swap: SwapRequest | null;
  gameId: string | null; game: GameStateSnapshot | null; managedIds: string[]; decision: Decision | null;
  notBefore: number; serverNow: number; permissions: Record<string, Record<number, TilePermissions>>;
  rents: Record<number, RentCalculation>; events: GameEvent[]; assets: Record<string, number>;
}
export interface AutoPlayNotice { id: string; playerId: string; reason: 'TIMEOUT' | 'OFFLINE' }
export interface RoomPacket { room: RoomView; frames: GameFrame[]; full: boolean; autoPlayed?: AutoPlayNotice[] }
export interface SessionInfo { token?: string; nextSeq: number; memberId?: string; roomId?: string }
export const ROOM_DEFAULTS: Partial<GameConfig> = {
  startingCash: 8_000_000, victoryCondition: 'LAST_MAN_STANDING',
  mandatoryAuction: false, freeParkingPool: false, doubleSalaryOnGo: false, jailRentCollection: false, allowTrading: false,
  targetCashGoal: 30_000_000, maxTurnLimit: 50,
};

export { roundDisplayMoney } from './money.js';
export { getPopupDuration, formatPopupEvent, formatEventLogMessage, getRentTransfer, isVisibleLogEvent, playerLogLabel, describeEventNotice, eventNoticeDuration, presentationDuration, DICE_ROLL_DURATION_MS, RENT_TRANSFER_DURATION_MS, type RentTransfer } from './presentation.js';
