// A real, throwaway Redis for tests, and the small part of Upstash's HTTP API the site uses.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const hasRedis = spawnSync('redis-server', ['--version']).status === 0;

// Reads one reply from `b` at `i`; returns [value, next index], or null when more bytes are needed.
function reply(b, i) {
  const end = b.indexOf('\r\n', i);
  if (end < 0) return null;
  const head = b.toString('utf8', i + 1, end);
  const type = String.fromCharCode(b[i]);
  if (type === '+') return [head, end + 2];
  if (type === '-') return [new Error(head), end + 2];
  if (type === ':') return [Number(head), end + 2];
  const n = Number(head);
  if (n < 0) return [null, end + 2];
  if (type === '$') return b.length < end + 4 + n ? null : [b.toString('utf8', end + 2, end + 2 + n), end + 4 + n];
  const list = [];
  let at = end + 2;
  for (let k = 0; k < n; k++) {
    const r = reply(b, at);
    if (!r) return null;
    list.push(r[0]);
    at = r[1];
  }
  return [list, at];
}

export async function startRedis() {
  const dir = mkdtempSync(join(tmpdir(), 'redis-'));
  const path = join(dir, 's');
  const server = spawn('redis-server', ['--port', '0', '--unixsocket', path, '--save', '', '--dir', dir], { stdio: 'ignore' });
  let socket;
  for (let i = 0; i < 100 && !socket; i++) {
    socket = await new Promise((done) => {
      const s = connect(path);
      s.once('connect', () => done(s));
      s.once('error', () => setTimeout(done, 30));
    });
  }
  const waiting = [];
  let buffer = Buffer.alloc(0);
  socket.on('data', (d) => {
    buffer = Buffer.concat([buffer, d]);
    for (let r; buffer.length && (r = reply(buffer, 0)); buffer = buffer.subarray(r[1])) waiting.shift()(r[0]);
  });
  const send = (command) => new Promise((done) => {
    waiting.push(done);
    const parts = command.map((c) => Buffer.from(String(c)));
    socket.write(Buffer.concat([Buffer.from(`*${parts.length}\r\n`), ...parts.flatMap((p) => [Buffer.from(`$${p.length}\r\n`), p, Buffer.from('\r\n')])]));
  });
  const redis = async (commands) => {
    const out = await Promise.all(commands.map(send));
    const bad = out.find((r) => r instanceof Error);
    if (bad) throw bad;
    return out;
  };
  return { redis, send, stop: () => { socket.destroy(); server.kill(); rmSync(dir, { recursive: true, force: true }); } };
}

/** Upstash's POST /pipeline, for running the whole site locally: node tests/redis.mjs [port] */
export async function serveRest(port) {
  const db = await startRedis();
  createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    const out = await Promise.all(JSON.parse(text).map(db.send));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(out.map((r) => (r instanceof Error ? { error: r.message } : { result: r }))));
  }).listen(port, '127.0.0.1');
  process.on('exit', db.stop);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
}
if (process.argv[1] === import.meta.filename) await serveRest(Number(process.argv[2] ?? 8079));
