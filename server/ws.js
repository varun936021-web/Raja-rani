// Minimal RFC 6455 server side: text messages, ping/pong and close. Enough for this game, no dependencies.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX = 4096;

export function accept(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13' || !key) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  const sum = createHash('sha1').update(key + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${sum}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.setTimeout(0);
  return new Conn(socket, head);
}

function frame(op, payload) {
  const n = payload.length;
  let h;
  if (n < 126) h = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([h, payload]);
}

class Conn {
  onmessage = () => {};
  onclose = () => {};
  alive = true;
  open = true;
  constructor(socket, head) {
    this.socket = socket;
    this.buf = head?.length ? Buffer.from(head) : Buffer.alloc(0);
    this.parts = [];
    socket.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); this.#read(); });
    socket.on('error', () => this.#gone());
    socket.on('close', () => this.#gone());
    socket.on('end', () => this.#gone());
    if (this.buf.length) queueMicrotask(() => this.#read());
  }
  send(obj) {
    if (this.open) this.socket.write(frame(1, Buffer.from(JSON.stringify(obj))));
  }
  ping() { if (this.open) this.socket.write(frame(9, Buffer.alloc(0))); }
  close(code = 1000) {
    if (!this.open) return;
    const b = Buffer.alloc(2); b.writeUInt16BE(code);
    this.socket.end(frame(8, b));
    this.#gone();
  }
  #gone() {
    if (!this.open) return;
    this.open = false;
    this.socket.destroySoon();
    this.onclose();
  }
  #read() {
    while (this.open && this.buf.length >= 2) {
      const fin = this.buf[0] & 0x80, op = this.buf[0] & 15;
      let len = this.buf[1] & 127, at = 2;
      if (!(this.buf[1] & 0x80) || len === 127) return this.close(1002);
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2); at = 4;
      }
      if (len > MAX) return this.close(1009);
      if (this.buf.length < at + 4 + len) return;
      const mask = this.buf.subarray(at, at + 4);
      const data = Buffer.from(this.buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(at + 4 + len);
      this.alive = true;
      if (op === 8) return this.close();
      if (op === 9) { this.socket.write(frame(10, data)); continue; }
      if (op === 10) continue;
      if (op !== 0 && op !== 1) return this.close(1003);
      this.parts.push(data);
      if (this.parts.reduce((s, p) => s + p.length, 0) > MAX) return this.close(1009);
      if (!fin) continue;
      const text = Buffer.concat(this.parts).toString('utf8');
      this.parts = [];
      this.onmessage(text);
    }
  }
}
