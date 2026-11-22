import { io, type Socket } from 'socket.io-client';
import type { Command, Receipt, RoomPacket, SessionInfo } from '@monopoly/protocol';

const TOKEN_KEY = 'monopoly-online-session-v1';
export class RoomConnection {
  readonly socket: Socket;
  memberId: string | null = null;
  ready = false;
  connected = false;
  nextSeq = 1;
  readonly hasStoredSession: boolean;
  onPacket: (packet: RoomPacket) => void = () => {};
  onStatus: (message?: string) => void = () => {};
  onRemoved: (message: string) => void = () => {};
  private queue: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private resumeOnPageShow = false;
  private readonly onPageHide = () => {
    // Page teardown does not run React effect cleanup; release the room before waiting for a heartbeat.
    this.resumeOnPageShow = this.socket.active;
    this.socket.disconnect();
  };
  private readonly onPageShow = () => {
    if (this.resumeOnPageShow) { this.resumeOnPageShow = false; this.socket.connect(); }
  };
  constructor() {
    let token: string | null = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch {}
    this.hasStoredSession = Boolean(token);
    this.socket = io({ autoConnect: false, auth: token ? { token } : {} });
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('pageshow', this.onPageShow);
    this.socket.on('connect', () => { this.connected = true; this.onStatus(); });
    this.socket.on('session', (info: SessionInfo) => {
      const hadRoom = this.memberId !== null;
      if (info.token) { try { localStorage.setItem(TOKEN_KEY, info.token); } catch {} this.socket.auth = { token: info.token }; }
      this.nextSeq = info.nextSeq; this.memberId = info.memberId ?? null; this.ready = true; this.onStatus();
      if (hadRoom && !this.memberId) this.onRemoved('房间已关闭或席位已释放，请重新创建或加入房间。');
    });
    this.socket.on('room', (packet: RoomPacket) => this.onPacket(packet));
    this.socket.on('identity', (info: { memberId: string }) => { this.memberId = info.memberId; this.onStatus(); });
    this.socket.on('removed', (message: string) => { this.memberId = null; this.onRemoved(message); });
    this.socket.on('disconnect', () => { this.ready = false; this.connected = false; this.generation++; this.onStatus('连接已断开，正在尝试恢复…'); });
    this.socket.on('replaced', () => { this.ready = false; this.onStatus('已在另一个窗口进入游戏，此窗口已停止操作。'); });
    this.socket.on('connect_error', (error: Error) => {
      this.onStatus(error.message);
      if (error.message.includes('凭证')) { try { localStorage.removeItem(TOKEN_KEY); } catch {} this.socket.auth = {}; this.memberId = null; }
    });
  }
  connect() { this.socket.connect(); }
  sync() { if (this.connected && this.ready) this.socket.emit('sync'); }
  async command(type: string, payload: Record<string, unknown> = {}, context: { roomId?: string; configRevision?: number; decisionId?: string } = {}): Promise<Receipt> {
    const generation = this.generation;
    const run = async () => {
      if (!this.connected || !this.ready || generation !== this.generation) throw new Error('连接尚未恢复，请稍后重试');
      const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
      const message: Command = { id, seq: this.nextSeq, type, payload, ...context };
      let receipt: Receipt | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!this.connected || generation !== this.generation) throw new Error('连接中断，请重连后查看当前状态');
        try { receipt = await this.socket.timeout(5000).emitWithAck('command', message); break; }
        catch { /* Retry with the exact same ID and sequence, never repeat the game action. */ }
      }
      if (!receipt) { this.ready = false; this.socket.disconnect().connect(); throw new Error('未收到操作确认，正在重新同步'); }
      this.nextSeq = receipt.nextSeq;
      if (!receipt.ok) { this.sync(); throw new Error(receipt.error ?? '操作失败'); }
      return receipt;
    };
    const pending = this.queue.then(run); this.queue = pending.catch(() => {}); return pending;
  }
  close() {
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('pageshow', this.onPageShow);
    this.resumeOnPageShow = false;
    this.socket.removeAllListeners(); this.socket.disconnect();
  }
}
