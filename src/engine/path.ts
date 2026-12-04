import type { RuleMatch } from './rules';

export interface Door {
  id: string;
  nodeId: string;        // node at which the door sits
  label?: string;
}

export interface RerouteDecision {
  id: string;
  fromNode: string;
  toNode: string;
  reason: string;        // rule id / matched text
  at: number;            // timestamp
}

export interface CheckpointRecord {
  id: string;
  nodeId: string;
  at: number;
}

export interface PathState {
  nodes: string[];
  currentIndex: number;
  currentNode: string | null;
  revealedDoors: string[];
  checkpoints: CheckpointRecord[];
  reroutes: RerouteDecision[];
  finished: boolean;
}

export class PathMachine {
  private nodes: string[];
  private doors: Map<string, Door>;
  private currentIndex = 0;
  private revealed = new Set<string>();
  private checkpoints: CheckpointRecord[] = [];
  private reroutes: RerouteDecision[] = [];
  private rerouteCounter = 0;

  constructor(nodes: string[], doors: Door[] = []) {
    if (!nodes.length) throw new Error('PathMachine requires at least one node');
    this.nodes = [...nodes];
    this.doors = new Map(doors.map(d => [d.id, d]));
  }

  get state(): PathState {
    return {
      nodes: [...this.nodes],
      currentIndex: this.currentIndex,
      currentNode: this.nodes[this.currentIndex] ?? null,
      revealedDoors: [...this.revealed],
      checkpoints: [...this.checkpoints],
      reroutes: [...this.reroutes],
      finished: this.currentIndex >= this.nodes.length - 1,
    };
  }

  currentNodeId(): string | null {
    return this.nodes[this.currentIndex] ?? null;
  }

  advance(): string | null {
    if (this.currentIndex < this.nodes.length - 1) this.currentIndex++;
    return this.currentNodeId();
  }

  applyMatch(match: RuleMatch, at: number = Date.now()): void {
    if (match.kind === 'door') {
      const doorId = match.target ?? match.ruleId;
      if (this.doors.has(doorId) && !this.revealed.has(doorId)) {
        this.revealed.add(doorId);
      }
      return;
    }
    if (match.kind === 'checkpoint') {
      const id = match.target ?? match.ruleId;
      const nodeId = this.currentNodeId();
      if (nodeId && !this.checkpoints.some(c => c.id === id)) {
        this.checkpoints.push({ id, nodeId, at });
      }
      return;
    }
    if (match.kind === 'reroute') {
      const target = match.target;
      if (!target) return;
      const idx = this.nodes.indexOf(target);
      if (idx < 0) return;
      const from = this.currentNodeId();
      if (from === target) return;
      this.reroutes.push({
        id: `reroute-${++this.rerouteCounter}`,
        fromNode: from ?? 'unknown',
        toNode: target,
        reason: match.matchedText,
        at,
      });
      this.currentIndex = idx;
    }
  }

  applyMatches(matches: RuleMatch[], at: number = Date.now()): void {
    for (const m of matches) this.applyMatch(m, at);
  }

  reset(): void {
    this.currentIndex = 0;
    this.revealed.clear();
    this.checkpoints = [];
    this.reroutes = [];
    this.rerouteCounter = 0;
  }
}
