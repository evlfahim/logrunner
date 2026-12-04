import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { replayFile, formatSummary } from '../src/dry-run/replay';
import type { Rule } from '../src/engine';

let dir: string;
let file: string;

const rules: Rule[] = [
  { id: 'door-1', kind: 'door', pattern: 'door', target: 'door-1' },
  { id: 'reroute-1', kind: 'reroute', pattern: 'redirect', target: 'node-c' },
  { id: 'cp-1', kind: 'checkpoint', pattern: 'checkpoint', target: 'cp-1' },
];

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'logrunner-dryrun-'));
  file = join(dir, 'log.jsonl');
  await writeFile(file, [
    JSON.stringify({ timestamp: 1000, message: '[info] boot' }),
    JSON.stringify({ timestamp: 1001, message: 'door opened: door-1' }),
    JSON.stringify({ timestamp: 1002, message: 'redirect to node-c' }),
    JSON.stringify({ timestamp: 1003, message: 'checkpoint reached' }),
    'plain text line',
  ].join('\n'));
});

afterAll(async () => { await rm(dir, { recursive: true, force: true }); });

describe('replayFile', () => {
  it('replays a JSONL file and applies rules', async () => {
    const r = await replayFile(file, { rules, nodes: ['node-a', 'node-b', 'node-c'], doors: [{ id: 'door-1', nodeId: 'node-b' }] });
    expect(r.totalLines).toBe(5);
    expect(r.matchedLines).toBe(3);
    expect(r.doorsRevealed).toContain('door-1');
    expect(r.state.reroutes).toHaveLength(1);
    expect(r.state.reroutes[0].toNode).toBe('node-c');
    expect(r.state.checkpoints).toHaveLength(1);
  });

  it('works without a path machine', async () => {
    const r = await replayFile(file, { rules });
    expect(r.totalLines).toBe(5);
    expect(r.state.nodes).toEqual([]);
  });

  it('formats a summary', async () => {
    const r = await replayFile(file, { rules, nodes: ['node-a', 'node-b', 'node-c'], doors: [{ id: 'door-1', nodeId: 'node-b' }] });
    const s = formatSummary(r);
    expect(s).toContain('lines replayed:  5');
    expect(s).toContain('door-1');
  });
});
