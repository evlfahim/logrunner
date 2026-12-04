import { describe, it, expect } from 'vitest';
import { PathMachine } from '../src/engine/path';
import type { RuleMatch } from '../src/engine/rules';

const nodes = ['start', 'login', 'dashboard', 'settings', 'end'];

function match(partial: Partial<RuleMatch> & { kind: RuleMatch['kind'] }): RuleMatch {
  return { ruleId: 'r1', eventId: 'e1', matchedText: 'x', ...partial };
}

describe('PathMachine', () => {
  it('starts at first node and advances', () => {
    const pm = new PathMachine(nodes);
    expect(pm.currentNodeId()).toBe('start');
    pm.advance();
    expect(pm.currentNodeId()).toBe('login');
    expect(pm.state.finished).toBe(false);
  });

  it('reveals a door when a door match arrives', () => {
    const pm = new PathMachine(nodes, [{ id: 'door-1', nodeId: 'login' }]);
    pm.applyMatch(match({ kind: 'door', target: 'door-1' }));
    expect(pm.state.revealedDoors).toContain('door-1');
    // duplicate reveal is idempotent
    pm.applyMatch(match({ kind: 'door', target: 'door-1' }));
    expect(pm.state.revealedDoors.filter(d => d === 'door-1')).toHaveLength(1);
  });

  it('ignores door matches for unknown doors', () => {
    const pm = new PathMachine(nodes, [{ id: 'door-1', nodeId: 'login' }]);
    pm.applyMatch(match({ kind: 'door', target: 'nope' }));
    expect(pm.state.revealedDoors).toHaveLength(0);
  });

  it('records checkpoints once per id', () => {
    const pm = new PathMachine(nodes);
    pm.applyMatch(match({ kind: 'checkpoint', target: 'cp-1' }), 100);
    pm.applyMatch(match({ kind: 'checkpoint', target: 'cp-1' }), 200);
    expect(pm.state.checkpoints).toHaveLength(1);
    expect(pm.state.checkpoints[0].nodeId).toBe('start');
  });

  it('reroutes to target node and records decision', () => {
    const pm = new PathMachine(nodes);
    pm.applyMatch(match({ kind: 'reroute', target: 'settings', matchedText: 'redirect' }), 50);
    expect(pm.currentNodeId()).toBe('settings');
    expect(pm.state.reroutes).toHaveLength(1);
    expect(pm.state.reroutes[0].fromNode).toBe('start');
    expect(pm.state.reroutes[0].toNode).toBe('settings');
  });

  it('ignores reroute to unknown node or same node', () => {
    const pm = new PathMachine(nodes);
    pm.applyMatch(match({ kind: 'reroute', target: 'missing' }));
    expect(pm.currentNodeId()).toBe('start');
    pm.applyMatch(match({ kind: 'reroute', target: 'start' }));
    expect(pm.state.reroutes).toHaveLength(0);
  });

  it('reset restores initial state', () => {
    const pm = new PathMachine(nodes, [{ id: 'd', nodeId: 'login' }]);
    pm.advance();
    pm.applyMatch(match({ kind: 'door', target: 'd' }));
    pm.reset();
    expect(pm.currentNodeId()).toBe('start');
    expect(pm.state.revealedDoors).toHaveLength(0);
  });

  it('throws on empty path', () => {
    expect(() => new PathMachine([])).toThrow();
  });
});
