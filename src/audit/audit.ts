import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { parseLogLine, matchRules, PathMachine, type LogEvent, type Rule, type RuleMatch, type PathState } from '../engine';

export type AuditEntryType = 'door_revealed' | 'reroute' | 'checkpoint';

export interface AuditEntry {
  type: AuditEntryType;
  at: number;
  lineNumber: number;
  message: string;
  ruleId: string;
  matchedText: string;
  // door_revealed
  doorId?: string;
  // reroute
  fromNode?: string;
  toNode?: string;
  // checkpoint
  checkpointId?: string;
  nodeId?: string;
}

export interface AuditSummary {
  totalEntries: number;
  doorsRevealed: number;
  reroutes: number;
  checkpoints: number;
  matchedLines: number;
  totalLines: number;
  currentNode: string | null;
  finished: boolean;
}

/** Build audit entries from a list of parsed lines (event + matches + lineNumber). */
export function buildAudit(lines: { event: LogEvent; matches: RuleMatch[]; lineNumber: number }[], nodes: string[], doors: { id: string; nodeId: string }[]): AuditEntry[] {
  const machine = nodes.length ? new PathMachine(nodes, doors) : null;
  const entries: AuditEntry[] = [];
  const seenDoors = new Set<string>();
  const seenCheckpoints = new Set<string>();

  for (const line of lines) {
    const before = machine?.state;
    machine?.applyMatches(line.matches, line.event.timestamp);
    const after = machine?.state;

    for (const m of line.matches) {
      if (m.kind === 'door') {
        const doorId = m.target ?? m.ruleId;
        if (doors.some(d => d.id === doorId) && !seenDoors.has(doorId)) {
          seenDoors.add(doorId);
          entries.push({ type: 'door_revealed', at: line.event.timestamp, lineNumber: line.lineNumber, message: line.event.message, ruleId: m.ruleId, matchedText: m.matchedText, doorId });
        }
      } else if (m.kind === 'checkpoint') {
        const id = m.target ?? m.ruleId;
        if (!seenCheckpoints.has(id) && (after?.checkpoints ?? []).some(c => c.id === id)) {
          seenCheckpoints.add(id);
          const cp = (after?.checkpoints ?? []).find(c => c.id === id)!;
          entries.push({ type: 'checkpoint', at: line.event.timestamp, lineNumber: line.lineNumber, message: line.event.message, ruleId: m.ruleId, matchedText: m.matchedText, checkpointId: id, nodeId: cp.nodeId });
        }
      } else if (m.kind === 'reroute') {
        const newReroutes = (after?.reroutes ?? []).slice((before?.reroutes ?? []).length);
        for (const r of newReroutes) {
          entries.push({ type: 'reroute', at: line.event.timestamp, lineNumber: line.lineNumber, message: line.event.message, ruleId: m.ruleId, matchedText: m.matchedText, fromNode: r.fromNode, toNode: r.toNode });
        }
      }
    }
  }
  return entries;
}

export function summarize(entries: AuditEntry[], totalLines: number, matchedLines: number, state: PathState | null): AuditSummary {
  return {
    totalEntries: entries.length,
    doorsRevealed: entries.filter(e => e.type === 'door_revealed').length,
    reroutes: entries.filter(e => e.type === 'reroute').length,
    checkpoints: entries.filter(e => e.type === 'checkpoint').length,
    matchedLines,
    totalLines,
    currentNode: state?.currentNode ?? null,
    finished: state?.finished ?? false,
  };
}

export function formatAuditSummary(s: AuditSummary): string {
  return [
    '--- LogRunner audit summary ---',
    `lines:           ${s.totalLines} (${s.matchedLines} matched)`,
    `entries:         ${s.totalEntries}`,
    `doors revealed:  ${s.doorsRevealed}`,
    `reroutes:        ${s.reroutes}`,
    `checkpoints:     ${s.checkpoints}`,
    `current node:    ${s.currentNode ?? '(none)'}`,
    `finished:        ${s.finished}`,
  ].join('\n');
}

export function entriesToJSONL(entries: AuditEntry[]): string {
  return entries.map(e => JSON.stringify(e)).join('\n') + (entries.length ? '\n' : '');
}

export function parseAuditJSONL(content: string): AuditEntry[] {
  return content.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l) as AuditEntry);
}

export async function writeAuditFile(filePath: string, entries: AuditEntry[]): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, entriesToJSONL(entries), 'utf8');
}

export async function readAuditFile(filePath: string): Promise<AuditEntry[]> {
  return parseAuditJSONL(await readFile(filePath, 'utf8'));
}

/** Replay a raw JSONL log file and produce audit entries + summary. */
export async function auditFile(filePath: string, opts: { rules: Rule[]; nodes?: string[]; doors?: { id: string; nodeId: string; label?: string }[] }) {
  const content = await readFile(filePath, 'utf8');
  const rawLines = content.split(/\r?\n/).filter(l => l.trim());
  const nodes = opts.nodes ?? [];
  const machine = nodes.length ? new PathMachine(nodes, opts.doors ?? []) : null;
  const lines: { event: LogEvent; matches: RuleMatch[]; lineNumber: number }[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    let raw = trimmed;
    let ts: number | undefined;
    if (trimmed.startsWith('{')) {
      try {
        const obj = JSON.parse(trimmed) as Record<string, unknown>;
        ts = typeof obj.timestamp === 'number' ? obj.timestamp : typeof obj.time === 'number' ? obj.time : undefined;
        raw = String(obj.raw ?? obj.message ?? obj.msg ?? obj.text ?? trimmed);
      } catch { /* keep raw */ }
    }
    const event = parseLogLine(raw, ts ?? Date.now());
    const matches = matchRules(event, opts.rules);
    if (matches.length) machine?.applyMatches(matches, event.timestamp);
    lines.push({ event, matches, lineNumber: i + 1 });
  }
  const entries = buildAudit(lines, nodes, opts.doors ?? []);
  const summary = summarize(entries, lines.length, lines.filter(l => l.matches.length).length, machine?.state ?? null);
  return { entries, summary, state: machine?.state ?? null, lines };
}
