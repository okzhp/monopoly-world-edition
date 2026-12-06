import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { Command, Receipt } from '@monopoly/protocol';
import { Store } from './store.js';
import { RoomService } from './rooms.js';
import { selectStaticEncoding } from './staticEncoding.js';

function serveAudio(req: IncomingMessage, res: ServerResponse, file: string) {
  const size = statSync(file).size;
  let start = 0, end = size - 1;
  res.setHeader('Accept-Ranges', 'bytes');
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    } else start = size;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return;
    }
    res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  res.setHeader('Content-Length', end - start + 1);
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = createReadStream(file, { start, end });
  stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
}

export async function startServer(options: { port?: number; host?: string; db?: string; presentationScale?: number; now?: () => number } = {}) {
  const store = new Store(options.db ?? process.env.DB_PATH ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../../data/monopoly.sqlite'));
  const service = new RoomService(store, options.now, options.presentationScale);
  const staticRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  const contentTypes: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg' };
  const http = createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.url === '/api/health') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, version: '0.7.0' })); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    try {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      let file = resolve(staticRoot, '.' + path);
      if (file !== staticRoot && !file.startsWith(staticRoot + sep)) { res.writeHead(403); res.end(); return; }
      try { if (!statSync(file).isFile()) file = resolve(staticRoot, 'index.html'); } catch { file = resolve(staticRoot, 'index.html'); }
      res.setHeader('Content-Type', contentTypes[extname(file)] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', extname(file) === '.html' ? 'no-cache' : path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
      if (extname(file) === '.mp3') { serveAudio(req, res, file); return; }
      const selected = selectStaticEncoding(file, req.headers['accept-encoding']);
      res.setHeader('Vary', 'Accept-Encoding');
      if (selected.encoding) res.setHeader('Content-Encoding', selected.encoding);
      const bytes = readFileSync(selected.file);
      res.setHeader('Content-Length', bytes.length);
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch { res.writeHead(404); res.end('请先运行 npm run build'); }
  });
  const origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean);
  const io = new Server(http, { pingInterval: 5000, pingTimeout: 5000, maxHttpBufferSize: 32_768, allowRequest: (req, done) => {
    const origin = req.headers.origin;
    let allowed = !origin || origins.includes(origin);
    try { allowed ||= new URL(origin!).host === req.headers.host; } catch {}
    done(null, allowed);
  } });
  const active = new Map<string, string>();
  const rates = new Map<string, { start: number; count: number }>();
  const permit = (key: string, max: number, window: number) => {
    const now = Date.now(); let rate = rates.get(key);
    if (!rate || now - rate.start > window) { rate = { start: now, count: 0 }; rates.set(key, rate); }
    return ++rate.count <= max;
  };
  io.use((socket, next) => {
    try {
      if (!permit(`connect:${socket.handshake.address}`, 100, 60_000)) throw new Error('连接过于频繁，请稍后重试');
      const token = socket.handshake.auth?.token;
      if (token !== undefined && (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))) throw new Error('登录凭证格式无效');
      const authenticated = store.authenticate(token); socket.data.sessionId = authenticated.session.id; socket.data.newToken = authenticated.token; next();
    } catch (error) { next(error instanceof Error ? error : new Error('连接失败')); }
  });
  service.onPublish = (room, frames, autoPlayed) => {
    const id = room.state.id;
    for (const socket of io.sockets.sockets.values()) if (socket.data.roomId === id && (!room.member(socket.data.sessionId) || room.state.phase === 'CLOSED')) {
      socket.leave(id); socket.data.roomId = undefined; socket.emit('removed', '你已离开房间或房间已关闭');
    }
    io.to(id).emit('room', { room: room.public(service.now()), frames, autoPlayed, full: false });
  };
  io.on('connection', socket => {
    const sessionId = String(socket.data.sessionId), previousId = active.get(sessionId);
    active.set(sessionId, socket.id);
    if (previousId && previousId !== socket.id) { const previous = io.sockets.sockets.get(previousId); previous?.emit('replaced'); previous?.disconnect(true); }
    service.connect(sessionId);
    const sync = () => {
      const room = service.roomFor(sessionId);
      if (room) { socket.join(room.state.id); socket.data.roomId = room.state.id; socket.emit('identity', { memberId: room.member(sessionId)!.id }); socket.emit('room', service.packet(room)); }
    };
    const memberRoom = service.roomFor(sessionId);
    socket.emit('session', { token: socket.data.newToken, nextSeq: store.session(sessionId).seq + 1, memberId: memberRoom?.member(sessionId)?.id, roomId: memberRoom?.state.id });
    sync();
    socket.on('sync', () => { if (active.get(sessionId) === socket.id && permit(`sync:${sessionId}`, 10, 10_000)) sync(); });
    socket.on('command', (command: Command, ack: (value: Receipt) => void) => {
      if (typeof ack !== 'function') return;
      if (active.get(sessionId) !== socket.id) { ack({ ok: false, error: '此窗口连接已失效', requestId: command?.id ?? '', nextSeq: store.session(sessionId).seq + 1 }); return; }
      if (!permit(`command:${sessionId}`, 80, 10_000) || (['CREATE', 'JOIN'].includes(command?.type) && !permit(`entry:${socket.handshake.address}`, 30, 60_000))) {
        ack({ ok: false, error: '操作过于频繁，请稍后重试', requestId: command?.id ?? '', nextSeq: store.session(sessionId).seq + 1 }); return;
      }
      try {
        const receipt = service.command(sessionId, command);
        if (receipt.ok && ['CREATE', 'JOIN'].includes(command.type)) sync();
        ack(receipt);
      } catch (error) { console.error('Command persistence failed:', error); ack({ ok: false, error: '操作未确认，请重试或重新连接', requestId: command?.id ?? '', nextSeq: store.session(sessionId).seq + 1 }); }
    });
    socket.on('disconnect', () => { if (active.get(sessionId) === socket.id) { active.delete(sessionId); service.disconnect(sessionId); } });
  });
  const timer = setInterval(() => { try { service.tick(); } catch (error) { console.error('Room tick failed:', error); } }, 100);
  const checkpoint = setInterval(() => { try { for (const room of service.rooms.values()) if (room.state.phase !== 'CLOSED') service.checkpoint(room); } catch (error) { console.error('Checkpoint failed:', error); } }, 2000);
  const sweep = setInterval(() => { const now = Date.now(); for (const [key, r] of rates) if (now - r.start > 120_000) rates.delete(key); }, 60_000);
  await new Promise<void>(resolveListen => http.listen(options.port ?? Number(process.env.PORT ?? 4001), options.host ?? process.env.HOST ?? '0.0.0.0', resolveListen));
  const address = http.address();
  return { io, http, store, service, port: typeof address === 'object' && address ? address.port : 4001,
    close: async () => { clearInterval(timer); clearInterval(checkpoint); clearInterval(sweep); for (const room of service.rooms.values()) service.checkpoint(room); await new Promise<void>(done => io.close(() => done())); store.close(); },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = await startServer(); console.log(`大富翁联机服务：http://localhost:${app.port}`);
  let closing = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => { if (!closing) { closing = true; await app.close(); process.exit(0); } });
}
