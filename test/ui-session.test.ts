import { describe, it, expect } from 'vitest';
import { Session } from '../src/ui/session';
import { startServer } from '../src/ui/server';

const rules = [
  { id: 'door-found', kind: 'door' as const, pattern: 'door', target: 'door-1' },
  { id: 'reroute-redirect', kind: 'reroute' as const, pattern: 'redirect', target: 'hall' },
];
const nodes = ['start', 'lobby', 'hall', 'exit'];
const doors = [{ id: 'door-1', nodeId: 'lobby' }];

describe('Session', () => {
  it('feeds lines, applies matches, keeps history', () => {
    const s = new Session({ rules, nodes, doors });
    s.feed('[info] door opened');
    s.feed('[info] redirecting');
    const st = s.state();
    expect(st.revealedDoors).toContain('door-1');
    expect(st.reroutes).toHaveLength(1);
    expect(st.currentNode).toBe('hall');
    expect(s.history()).toHaveLength(2);
  });

  it('reset clears history and state', () => {
    const s = new Session({ rules, nodes, doors });
    s.feed('door');
    s.reset();
    expect(s.history()).toHaveLength(0);
    expect(s.state().revealedDoors).toHaveLength(0);
  });
});

describe('server', () => {
  it('serves state, feeds, and resets over HTTP', async () => {
    const { port, close } = await startServer({ rules, nodes, doors });
    try {
      const base = `http://127.0.0.1:${port}`;
      const r1 = await fetch(`${base}/api/feed`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: 'door opened' }) });
      expect(r1.status).toBe(200);
      const r2 = await fetch(`${base}/api/state`);
      const data = await r2.json();
      expect(data.state.revealedDoors).toContain('door-1');
      expect(data.doors).toHaveLength(1);
      const r3 = await fetch(`${base}/api/reset`, { method: 'POST' });
      expect(r3.status).toBe(200);
      const r4 = await fetch(`${base}/api/state`);
      const d2 = await r4.json();
      expect(d2.state.revealedDoors).toHaveLength(0);
      const r5 = await fetch(`${base}/`);
      expect(r5.status).toBe(200);
      expect(await r5.text()).toContain('LogRunner');
    } finally { await close(); }
  });
});
