import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { auditFile, buildAudit, summarize, formatAuditSummary, entriesToJSONL, parseAuditJSONL, writeAuditFile, readAuditFile } from '../src/audit/audit';
import { parseLogLine, matchRules } from '../src/engine';
import type { Rule } from '../src/engine';

const rules: Rule[] = [
  { id: 'door-found', kind: 'door', pattern: 'door', target: 'door-1' },
  { id: 'reroute-redirect', kind: 'reroute', pattern: 'redirect', target: 'hall' },
  { id: 'checkpoint-save', kind: 'checkpoint', pattern: 'checkpoint', target: 'cp-1' },
];
const nodes = ['start', 'lobby', 'hall', 'vault', 'exit'];
const doors = [{ id: 'door-1', nodeId: 'lobby' }];

describe('audit', () => {
  let dir: string;
  beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'logrunner-audit-')); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it('builds entries from lines', () => {
    const lines = [
      { event: parseLogLine('door found', 1000), matches: matchRules(parseLogLine('door found', 1000), rules), lineNumber: 1 },
      { event: parseLogLine('redirect to hall', 1001), matches: matchRules(parseLogLine('redirect to hall', 1001), rules), lineNumber: 2 },
      { event: parseLogLine('checkpoint saved', 1002), matches: matchRules(parseLogLine('checkpoint saved', 1002), rules), lineNumber: 3 },
    ];
    // recompute matches consistently
    lines.forEach(l => { l.matches = matchRules(l.event, rules); });
    const entries = buildAudit(lines, nodes, doors);
    expect(entries.map(e => e.type)).toEqual(['door_revealed', 'reroute', 'checkpoint']);
    expect(entries[0].doorId).toBe('door-1');
    expect(entries[1].toNode).toBe('hall');
    expect(entries[2].checkpointId).toBe('cp-1');
  });

  it('auditFile replays a JSONL file and summarizes', async () => {
    const file = path.join(dir, 'log.jsonl');
    await writeFile(file, [
      JSON.stringify({ timestamp: 1000, message: 'door found' }),
      JSON.stringify({ timestamp: 1001, message: 'redirect to hall' }),
      JSON.stringify({ timestamp: 1002, message: 'checkpoint saved' }),
      JSON.stringify({ timestamp: 1003, message: 'unrelated' }),
    ].join('\n'));
    const { entries, summary, state } = await auditFile(file, { rules, nodes, doors });
    expect(entries).toHaveLength(3);
    expect(summary.totalLines).toBe(4);
    expect(summary.matchedLines).toBe(3);
    expect(summary.doorsRevealed).toBe(1);
    expect(summary.reroutes).toBe(1);
    expect(summary.checkpoints).toBe(1);
    expect(state.currentNode).toBe('hall');
  });

  it('writes and reads JSONL audit file', async () => {
    const file = path.join(dir, 'audit.jsonl');
    const entries = [{ type: 'door_revealed' as const, at: 1, lineNumber: 1, message: 'door', ruleId: 'door-found', matchedText: 'door', doorId: 'door-1' }];
    await writeAuditFile(file, entries);
    const back = await readAuditFile(file);
    expect(back).toEqual(entries);
    expect(entriesToJSONL(entries).trim().split('\n')).toHaveLength(1);
    expect(parseAuditJSONL(entriesToJSONL(entries))).toEqual(entries);
  });

  it('formats summary', () => {
    const s = summarize([{ type: 'reroute', at: 1, lineNumber: 1, message: 'x', ruleId: 'r', matchedText: 'x' }], 5, 2, { nodes, currentIndex: 2, currentNode: 'hall', revealedDoors: [], checkpoints: [], reroutes: [], finished: false });
    const out = formatAuditSummary(s);
    expect(out).toContain('reroutes:        1');
    expect(out).toContain('current node:    hall');
  });
});
