import { readFile } from 'node:fs/promises';
import { parseLogLine, matchRules, type LogEvent, type Rule, type RuleMatch } from '../engine';
import { PathMachine, type PathState } from '../engine';

export interface ReplayLine {
  event: LogEvent;
  matches: RuleMatch[];
  lineNumber: number;
}

export interface ReplayResult {
  lines: ReplayLine[];
  state: PathState;
  totalLines: number;
  matchedLines: number;
  doorsRevealed: string[];
  checkpoints: number;
  reroutes: number;
}

export interface ReplayOptions {
  rules: Rule[];
  nodes?: string[];
  doors?: { id: string; nodeId: string; label?: string }[];
  /** timestamps from the file are used when present, else Date.now() */
  useFileTimestamps?: boolean;
}

/** Extract the raw log line from a JSONL record. */
function rawFromRecord(line: string): { raw: string; timestamp?: number } {
  const trimmed = line.trim();
  if (!trimmed) return { raw: '' };
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const ts = typeof obj.timestamp === 'number' ? obj.timestamp : typeof obj.time === 'number' ? obj.time : undefined;
      const raw = String(obj.raw ?? obj.message ?? obj.msg ?? obj.text ?? trimmed);
      return { raw, timestamp: ts };
    } catch {
      return { raw: trimmed };
    }
  }
  return { raw: trimmed };
}

export async function replayFile(path: string, opts: ReplayOptions): Promise<ReplayResult> {
  const content = await readFile(path, 'utf8');
  const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
  const machine = opts.nodes ? new PathMachine(opts.nodes, opts.doors ?? []) : null;
  const out: ReplayLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const { raw, timestamp } = rawFromRecord(lines[i]);
    if (!raw) continue;
    const event = parseLogLine(raw, timestamp ?? Date.now());
    const matches = matchRules(event, opts.rules);
    if (machine && matches.length) machine.applyMatches(matches, event.timestamp);
    out.push({ event, matches, lineNumber: i + 1 });
  }

  const state = machine ? machine.state : {
    nodes: opts.nodes ?? [],
    currentIndex: 0,
    currentNode: null,
    revealedDoors: [],
    checkpoints: [],
    reroutes: [],
    finished: false,
  };

  return {
    lines: out,
    state,
    totalLines: out.length,
    matchedLines: out.filter(l => l.matches.length > 0).length,
    doorsRevealed: state.revealedDoors,
    checkpoints: state.checkpoints.length,
    reroutes: state.reroutes.length,
  };
}

export function formatSummary(result: ReplayResult): string {
  const s = result.state;
  const lines = [
    '--- LogRunner dry-run summary ---',
    `lines replayed:  ${result.totalLines}`,
    `matched lines:   ${result.matchedLines}`,
    `doors revealed:  ${result.doorsRevealed.length ? result.doorsRevealed.join(', ') : '(none)'}`,
    `checkpoints:     ${result.checkpoints}`,
    `reroutes:        ${result.reroutes}`,
    `current node:    ${s.currentNode ?? '(none)'}`,
    `finished:        ${s.finished}`,
  ];
  if (s.reroutes.length) {
    lines.push('reroute decisions:');
    for (const r of s.reroutes) lines.push(`  ${r.fromNode} -> ${r.toNode} (${r.reason})`);
  }
  return lines.join('\n');
}
