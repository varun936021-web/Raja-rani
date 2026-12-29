import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GameError, Room } from './game.js';
import { accept } from './ws.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O: easy to read aloud
const EMPTY_ROOM_MS = 10 * 60_000;
const MAX_ROOMS = 2000;

function lanAddresses(port) {
  return Object.values(networkInterfaces()).flat()
    .filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'))
    .map((n) => `http://${n.address}:${port}`);
}

export function createGameServer({ timing } = {}) {
  const rooms = new Map();       // code -> { room, socks: Map(playerId -> Conn), emptySince }
  const conns = new Set();

  const http = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/healthz') { res.end('ok'); return; }
      if (path === '/') path = '/index.html';
      const file = normalize(join(PUBLIC, path));
      if (!file.startsWith(PUBLIC + sep)) { res.writeHead(404).end(); return; }
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
      const headers = { ETag: tag, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers).end(); return; }
      res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': info.size });
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  });

  function broadcast(entry) {
    for (const [id, c] of entry.socks) {
      const state = entry.room.viewFor(id);
      if (state) c.send({ t: 'state', state });
      else { c.send({ t: 'removed' }); entry.socks.delete(id); c.seat = null; }
    }
  }

  function newRoom() {
    if (rooms.size >= MAX_ROOMS) throw new GameError('The palace is full right now. Try again in a few minutes.');
    let code;
    do code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
    const entry = { socks: new Map(), emptySince: null };
    entry.room = new Room(code, { timing, notify: () => broadcast(entry) });
    rooms.set(code, entry);
    return entry;
  }
  function findRoom(code) {
    const entry = rooms.get(String(code ?? '').toUpperCase().trim());
    if (!entry) throw new GameError('No room has that code. Check it with the host.');
    return entry;
  }
  function sit(conn, entry, player) {
    unseat(conn);
    const old = entry.socks.get(player.id);
    if (old && old !== conn) { old.seat = null; old.send({ t: 'elsewhere' }); }
    entry.socks.set(player.id, conn);
    conn.seat = { entry, id: player.id };
    const port = http.address()?.port;
    conn.send({ t: 'joined', code: entry.room.code, token: player.token, lan: lanAddresses(port) });
    entry.room.setConnected(player.id, true);
    conn.send({ t: 'state', state: entry.room.viewFor(player.id) });
  }
  function unseat(conn, leaving = false) {
    const seat = conn.seat;
    if (!seat) return;
    conn.seat = null;
    seat.entry.socks.delete(seat.id);
    if (leaving) seat.entry.room.leave(seat.id);
    else seat.entry.room.setConnected(seat.id, false);
  }

  const actions = {
    create(c, m) {
      const entry = newRoom();
      try { sit(c, entry, entry.room.addPlayer(m.name)); }
      catch (e) { rooms.delete(entry.room.code); throw e; }
    },
    join(c, m) { const e = findRoom(m.code); sit(c, e, e.room.addPlayer(m.name)); },
    resume(c, m) {
      const e = rooms.get(String(m.code ?? ''));
      const p = e?.room.players.find((x) => x.token && x.token === m.token);
      // `soft` is a new tab trying a remembered seat: never steal one that is in use.
      if (!p || (m.soft && p.connected)) return c.send({ t: 'noresume' });
      sit(c, e, p);
    },
    leave(c) { unseat(c, true); c.send({ t: 'left' }); },
    start(c) { c.seat?.entry.room.start(c.seat.id); },
    bots(c) { c.seat?.entry.room.addBots(c.seat.id); },
    remove(c, m) { c.seat?.entry.room.remove(c.seat.id, m.id); },
    ready(c) { c.seat?.entry.room.ready(c.seat.id); },
    others(c) {
      const room = c.seat?.entry.room;
      if (room) c.send({ t: 'others', turn: room.turn, phase: room.phase, list: room.othersFor(c.seat.id) });
    },
    guess(c, m) { c.seat?.entry.room.guess(c.seat.id, m.targetId, m.turn); },
  };

  http.on('upgrade', (req, socket, head) => {
    // Only pages served by this server may connect.
    let sameOrigin = true;
    try { if (req.headers.origin) sameOrigin = new URL(req.headers.origin).host === req.headers.host; } catch { sameOrigin = false; }
    if (!sameOrigin) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    const conn = accept(req, socket, head);
    if (!conn) return;
    conns.add(conn);
    conn.budget = 30;
    conn.onclose = () => { conns.delete(conn); unseat(conn); };
    conn.onmessage = (text) => {
      if (--conn.budget < 0) return conn.close(1008);
      let m;
      try { m = JSON.parse(text); } catch { return; }
      if (!m || typeof m !== 'object' || !Object.hasOwn(actions, m.t)) return;
      try { actions[m.t](conn, m); }
      catch (e) {
        if (!(e instanceof GameError)) console.error(e);
        conn.send({ t: 'error', message: e instanceof GameError ? e.message : 'Something went wrong. Try again.' });
      }
    };
  });

  const beat = setInterval(() => {
    for (const c of conns) {
      if (!c.alive) { c.close(1001); continue; }
      c.alive = false; c.ping();
    }
    const now = Date.now();
    for (const [code, e] of rooms) {
      if (e.room.humansOnline) e.emptySince = null;
      else if (!e.emptySince) e.emptySince = now;
      else if (now - e.emptySince > EMPTY_ROOM_MS) { e.room.destroy(); rooms.delete(code); }
    }
  }, 15000);
  const refill = setInterval(() => { for (const c of conns) c.budget = Math.min(30, c.budget + 10); }, 1000);

  http.on('close', () => { clearInterval(beat); clearInterval(refill); for (const e of rooms.values()) e.room.destroy(); });
  http.stop = () => { for (const c of conns) c.close(1001); http.close(); http.closeAllConnections(); };
  return http;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3000;
  const server = createGameServer();
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Set PORT to another number and try again.` : e);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`\n  Raja Rani is open\n\n  This computer:   http://localhost:${port}`);
    for (const a of lanAddresses(port)) console.log(`  Same Wi-Fi:      ${a}`);
    console.log('');
  });
}
