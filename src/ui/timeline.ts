import { PathMachine, type PathState, type Rule } from '../engine';
import type { SessionLine } from './session';

export interface TimelineDoorEvent {
  doorId: string;
  lineNumber: number;
  message: string;
}

export interface TimelineRerouteEvent {
  id: string;
  fromNode: string;
  toNode: string;
  reason: string;
  lineNumber: number;
}

export interface TimelineSnapshot {
  index: number;          // 0-based line index (-1 = before any line)
  lineNumber: number | null;
  state: PathState;
  doorsOpened: TimelineDoorEvent[];   // doors revealed by lines <= index
  reroutes: TimelineRerouteEvent[];   // reroutes from lines <= index
  currentLine: SessionLine | null;
}

/**
 * Replay the history up to `index` (inclusive) and return the path state
 * at that point, plus which line opened each door and which line rerouted.
 */
export function timelineAt(
  history: SessionLine[],
  rules: Rule[],
  nodes: string[],
  doors: { id: string; nodeId: string; label?: string }[],
  index: number,
): TimelineSnapshot {
  const machine = new PathMachine(nodes, doors);
  const doorsOpened: TimelineDoorEvent[] = [];
  const reroutes: TimelineRerouteEvent[] = [];
  const limit = Math.min(index, history.length - 1);
  for (let i = 0; i <= limit; i++) {
    const line = history[i];
    for (const m of line.matches) {
      if (m.kind === 'door') {
        const doorId = m.target ?? m.ruleId;
        if (doors.some(d => d.id === doorId) && !doorsOpened.some(d => d.doorId === doorId)) {
          doorsOpened.push({ doorId, lineNumber: line.lineNumber, message: line.event.message });
        }
      }
      if (m.kind === 'reroute') {
        const idx = machine.state.nodes.indexOf(m.target ?? '');
        if (idx >= 0) {
          reroutes.push({ id: `reroute-${reroutes.length + 1}`, fromNode: machine.state.currentNode ?? 'unknown', toNode: m.target ?? '', reason: m.matchedText, lineNumber: line.lineNumber });
        }
      }
    }
    machine.applyMatches(line.matches, line.event.timestamp);
  }
  const state = machine.state;
  const currentLine = limit >= 0 ? history[limit] : null;
  return {
    index: limit,
    lineNumber: currentLine ? currentLine.lineNumber : null,
    state,
    doorsOpened,
    reroutes,
    currentLine,
  };
}
