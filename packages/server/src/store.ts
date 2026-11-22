import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Receipt } from '@monopoly/protocol';

export interface Session { id: string; seq: number }
export class Store {
  readonly db: DatabaseSync;
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, tokenHash TEXT UNIQUE NOT NULL, seq INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts (sessionId TEXT NOT NULL, requestId TEXT NOT NULL, seq INTEGER NOT NULL, fingerprint TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(sessionId, requestId));`);
  }
  authenticate(token?: string): { session: Session; token?: string } {
    if (token) {
      const row = this.db.prepare('SELECT id,seq FROM sessions WHERE tokenHash=?').get(this.hash(token)) as unknown as Session | undefined;
      if (!row) throw new Error('登录凭证失效，请重新进入');
      return { session: row };
    }
    const value = randomBytes(32).toString('hex'), session = { id: randomUUID(), seq: 0 };
    this.db.prepare('INSERT INTO sessions(id,tokenHash) VALUES(?,?)').run(session.id, this.hash(value));
    return { session, token: value };
  }
  hash(value: string) { return createHash('sha256').update(value).digest('hex'); }
  session(id: string) { return this.db.prepare('SELECT id,seq FROM sessions WHERE id=?').get(id) as unknown as Session; }
  cached(sessionId: string, id: string) { return this.db.prepare('SELECT fingerprint,data,seq FROM receipts WHERE sessionId=? AND requestId=?').get(sessionId, id) as { fingerprint: string; data: string; seq: number } | undefined; }
  loadRooms(): unknown[] { return this.db.prepare('SELECT data FROM rooms').all().map(row => JSON.parse(String(row.data))); }
  saveRoom(id: string, data: unknown) { this.db.prepare('INSERT OR REPLACE INTO rooms VALUES(?,?)').run(id, JSON.stringify(data)); }
  commit(sessionId: string, seq: number, id: string, fingerprint: string, receipt: Receipt, save: () => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      save();
      this.db.prepare('UPDATE sessions SET seq=? WHERE id=?').run(seq, sessionId);
      this.db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)').run(sessionId, id, seq, fingerprint, JSON.stringify(receipt));
      this.db.prepare('DELETE FROM receipts WHERE sessionId=? AND seq < ?').run(sessionId, seq - 256);
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  close() { this.db.close(); }
}
