import { parseLogLine, matchRules, PathMachine, type LogEvent, type Rule, type RuleMatch, type PathState } from '../engine';

export interface SessionLine {
  event: LogEvent;
  matches: RuleMatch[];
  lineNumber: number;
}

export interface SessionOptions {
  rules: Rule[];
  nodes: string[];
  doors?: { id: string; nodeId: string; label?: string }[];
}

/**
 * Framework-free session: feeds raw log lines into the engine and keeps
 * the full history for the UI (live stream, timeline, audit).
 */
export class Session {
  private machine: PathMachine;
  private rules: Rule[];
  private lines: SessionLine[] = [];
  private listeners: Array<(line: SessionLine) => void> = [];

  constructor(opts: SessionOptions) {
    if (!opts.nodes.length) throw new Error('Session requires at least one node');
    this.rules = opts.rules;
    this.machine = new PathMachine(opts.nodes, opts.doors ?? []);
  }

  feed(raw: string, timestamp: number = Date.now()): SessionLine {
    const event = parseLogLine(raw, timestamp);
    const matches = matchRules(event, this.rules);
    if (matches.length) this.machine.applyMatches(matches, event.timestamp);
    const line: SessionLine = { event, matches, lineNumber: this.lines.length + 1 };
    this.lines.push(line);
    for (const fn of this.listeners) fn(line);
    return line;
  }

  onLine(fn: (line: SessionLine) => void): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(f => f !== fn); };
  }

  state(): PathState { return this.machine.state; }
  history(): SessionLine[] { return [...this.lines]; }
  reset(): void {
    this.machine.reset();
    this.lines = [];
  }
}
