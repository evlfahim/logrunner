import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Session, type SessionLine } from './session';
import { buildAudit, entriesToJSONL } from '../audit/audit';
import type { Rule } from '../engine';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

export interface ServerOptions {
  port?: number;
  rules?: Rule[];
  nodes?: string[];
  doors?: { id: string; nodeId: string; label?: string }[];
}

export function createApp(opts: ServerOptions = {}) {
  const session = new Session({
    rules: opts.rules ?? defaultRules(),
    nodes: opts.nodes ?? ['start', 'lobby', 'hall', 'vault', 'exit'],
    doors: opts.doors ?? defaultDoors(),
  });

  const clients = new Set<ServerResponse>();
  session.onLine(line => {
    const payload = `data: ${JSON.stringify(line)}\n\n`;
    for (const res of clients) res.write(payload);
  });

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const p = url.pathname;

      if (p === '/api/state' && req.method === 'GET') {
        return sendJson(res, 200, { state: session.state(), history: session.history(), doors: opts.doors ?? defaultDoors() });
      }
      if (p === '/api/feed' && req.method === 'POST') {
        const body = await readBody(req);
        const parsed = JSON.parse(body || '{}') as { raw?: string };
        if (!parsed.raw) return sendJson(res, 400, { error: 'raw required' });
        const line = session.feed(parsed.raw);
        return sendJson(res, 200, line);
      }
      if (p === '/api/reset' && req.method === 'POST') {
        session.reset();
        return sendJson(res, 200, { state: session.state() });
      }
      if (p === '/api/stream' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        res.write('retry: 1000\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (p === '/api/timeline' && req.method === 'GET') {
        const idx = Number(url.searchParams.get('index') ?? '-1');
        return sendJson(res, 200, session.timeline(idx));
      }
      if (p === '/api/audit/jsonl' && req.method === 'GET') {
        const entries = buildAudit(session.history(), session.nodes, session.doors);
        res.writeHead(200, { 'Content-Type': 'application/jsonl; charset=utf-8' });
        return res.end(entriesToJSONL(entries));
      }
      if (p === '/api/audit' && req.method === 'GET') {
        const state = session.state();
        const audit = session.history().flatMap(l =>
          l.matches.map(m => ({ lineNumber: l.lineNumber, kind: m.kind, ruleId: m.ruleId, target: m.target, matchedText: m.matchedText, at: l.event.timestamp }))
        );
        return sendJson(res, 200, { state, audit });
      }

      // static files
      const rel = p === '/' ? '/index.html' : p;
      const filePath = path.join(PUBLIC_DIR, rel);
      if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: 'forbidden' });
      const data = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      sendJson(res, 404, { error: 'not found' });
    }
  });

  return { server, session };
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', c => { buf += c; if (buf.length > 1_000_000) reject(new Error('too large')); });
    req.on('end', () => resolve(buf));
    req.on('error', reject);
  });
}

function defaultRules(): Rule[] {
  return [
    { id: 'door-found', kind: 'door', pattern: 'door', target: 'door-1', description: 'A door appears' },
    { id: 'reroute-redirect', kind: 'reroute', pattern: 'redirect', target: 'hall', description: 'Path reroutes to hall' },
    { id: 'checkpoint-save', kind: 'checkpoint', pattern: 'checkpoint', target: 'cp-1', description: 'Save checkpoint' },
  ];
}

function defaultDoors() {
  return [
    { id: 'door-1', nodeId: 'lobby', label: 'Hidden lobby door' },
    { id: 'door-2', nodeId: 'vault', label: 'Vault door' },
  ];
}

export function startServer(opts: ServerOptions = {}): Promise<{ port: number; close: () => Promise<void> }> {
  const { server } = createApp(opts);
  return new Promise((resolve, reject) => {
    server.listen(opts.port ?? 0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ port, close: () => new Promise(r => server.close(() => r())) });
    });
    server.on('error', reject);
  });
}

// CLI entry
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.env.PORT ?? 4173);
  startServer({ port }).then(({ port }) => {
    console.log(`LogRunner UI on http://127.0.0.1:${port}`);
  }).catch(err => {
    const e = err as NodeJS.ErrnoException;
    if (e && e.code === 'EADDRINUSE') {
      console.error(`Error: port ${port} is already in use. Set PORT to a different port (e.g. PORT=5000 npm run ui).`);
    } else {
      console.error(`Error: ${e?.message ?? err}`);
    }
    process.exit(1);
  });
}
