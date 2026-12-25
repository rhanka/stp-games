// The side of the server of a WebSocket (RFC 6455), as small as the rooms need: text and binary, no extension. Node has only the side of the client.
// It stands in for the one of the rooms: their module brings its own.
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { BROKEN, type Data, type Guest, type Link } from '../../src/core/net/wire';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const LARGEST = 16_384;
/** Milliseconds without a byte before a question, then before the end. */
const QUIET = 20_000;

const frame = (kind: number, body: Uint8Array): Buffer => {
  const head = body.length < 126 ? Buffer.from([0x80 | kind, body.length]) : Buffer.from([0x80 | kind, 126, body.length >> 8, body.length & 255]);
  return Buffer.concat([head, body]);
};

/** Answers the request, then gives the link to whoever takes it. False when it is not a WebSocket. */
export function accept(request: IncomingMessage, socket: Duplex, early: Buffer, attach: (link: Link) => Guest): boolean {
  const key = request.headers['sec-websocket-key'];
  if (request.headers.upgrade?.toLowerCase() !== 'websocket' || request.headers['sec-websocket-version'] !== '13' || !key) return false;
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nCache-Control: no-store\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + GUID).digest('base64')}\r\n\r\n`);

  let closed = false;
  let waiting = early;
  let parts: { kind: number; data: Buffer[]; size: number } | null = null;
  let asked = false;
  const send = (kind: number, body: Uint8Array) => { if (socket.writable) socket.write(frame(kind, body)); };
  const close = (code: number, reason: string) => {
    if (closed) return;
    closed = true;
    clearInterval(quiet);
    const text = Buffer.from(reason).subarray(0, 123);
    const body = Buffer.alloc(2 + text.length);
    body.writeUInt16BE(code);
    text.copy(body, 2);
    if (code !== BROKEN) send(8, body);
    socket.end();
    setTimeout(() => socket.destroy(), 2000).unref();
  };
  const guest = attach({ send: (data) => (typeof data === 'string' ? send(1, Buffer.from(data)) : send(2, data)), close });
  /** The page has gone, or has broken the rules. */
  const lose = (code = BROKEN) => {
    if (closed) return;
    close(code, '');
    guest.ended();
  };
  const quiet = setInterval(() => {
    if (asked) return lose();
    asked = true;
    send(9, Buffer.alloc(0));
  }, QUIET);

  const read = () => {
    while (!closed && waiting.length >= 2) {
      const [first, second] = waiting;
      const kind = first & 15;
      let at = 2;
      let size = second & 127;
      if (size === 126) {
        if (waiting.length < 4) return;
        size = waiting.readUInt16BE(2);
        at = 4;
      }
      if (first & 0x70 || !(second & 128) || size === 127 || size > LARGEST || (kind >= 8 && (size > 125 || !(first & 128)))) return lose(1002);
      if (waiting.length < at + 4 + size) return;
      const mask = waiting.subarray(at, at + 4);
      const body = Buffer.from(waiting.subarray(at + 4, at + 4 + size).map((byte, i) => byte ^ mask[i & 3]));
      waiting = waiting.subarray(at + 4 + size);
      if (kind === 8) return lose(1000);
      if (kind === 9) send(10, body);
      if (kind >= 8) continue;
      if ((kind === 0) !== (parts !== null)) return lose(1002);
      parts ??= { kind, data: [], size: 0 };
      parts.data.push(body);
      parts.size += size;
      if (parts.size > LARGEST) return lose(1009);
      if (!(first & 128)) continue;
      const whole = Buffer.concat(parts.data);
      const data: Data = parts.kind === 1 ? whole.toString() : new Uint8Array(whole);
      parts = null;
      guest.message(data);
    }
  };
  socket.on('data', (bytes: Buffer) => {
    asked = false;
    waiting = Buffer.concat([waiting, bytes]);
    read();
  });
  socket.on('close', () => lose());
  socket.on('end', () => lose());
  socket.on('error', () => lose());
  read();
  return true;
}
