import { describe, it, expect } from 'vitest';
import { Session } from '../src/ui/session';

const rules = [
  { id: 'door-found', kind: 'door' as const, pattern: 'door', target: 'door-1' },
  { id: 'reroute-redirect', kind: 'reroute' as const, pattern: 'redirect', target: 'hall' },
];
const nodes = ['start', 'lobby', 'hall', 'exit'];
const doors = [{ id: 'door-1', nodeId: 'lobby' }];

describe('timeline', () => {
  it('reports state and door opener at each index', () => {
    const s = new Session({ rules, nodes, doors });
    s.feed('door opened');
    s.feed('redirecting');
    s.feed('plain line');
    const t0 = s.timeline(0);
    expect(t0.state.revealedDoors).toContain('door-1');
    expect(t0.state.currentNode).toBe('start');
    expect(t0.doorsOpened).toHaveLength(1);
    expect(t0.doorsOpened[0].lineNumber).toBe(1);
    const t1 = s.timeline(1);
    expect(t1.state.currentNode).toBe('hall');
    expect(t1.reroutes).toHaveLength(1);
    expect(t1.reroutes[0].lineNumber).toBe(2);
    const t2 = s.timeline(2);
    expect(t2.state.revealedDoors).toContain('door-1');
    expect(t2.doorsOpened).toHaveLength(1);
    const tBefore = s.timeline(-1);
    expect(tBefore.state.currentNode).toBe('start');
    expect(tBefore.doorsOpened).toHaveLength(0);
    expect(tBefore.currentLine).toBeNull();
  });

  it('serves timeline over HTTP', async () => {
    const { startServer } = await import('../src/ui/server');
    const { port, close } = await startServer({ rules, nodes, doors });
    try {
      const base = `http://127.0.0.1:${port}`;
      await fetch(`${base}/api/feed`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: 'door opened' }) });
      const r = await fetch(`${base}/api/timeline?index=0`);
      expect(r.status).toBe(200);
      const data = await r.json();
      expect(data.doorsOpened).toHaveLength(1);
      expect(data.doorsOpened[0].doorId).toBe('door-1');
    } finally { await close(); }
  });
});
