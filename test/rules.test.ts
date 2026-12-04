import { describe, it, expect } from 'vitest';
import { parseLogLine } from '../src/engine/log-event';
import { matchRule, matchRules, type Rule } from '../src/engine/rules';

const rules: Rule[] = [
  { id: 'door-1', kind: 'door', pattern: 'door', target: 'door-1' },
  { id: 'reroute-1', kind: 'reroute', pattern: 'redirect', target: 'alt-path' },
  { id: 'cp-1', kind: 'checkpoint', pattern: 'checkpoint', target: 'cp-1' },
  { id: 'err-1', kind: 'door', pattern: 'error|failed', regex: true, target: 'error-door' },
];

describe('matchRule', () => {
  it('matches substring case-insensitively', () => {
    const e = parseLogLine('a DOOR opened', 1);
    const m = matchRule(rules[0], e);
    expect(m?.target).toBe('door-1');
    expect(m?.matchedText.toLowerCase()).toBe('door');
  });
  it('matches regex pattern', () => {
    const e = parseLogLine('request failed', 1);
    const m = matchRule(rules[3], e);
    expect(m?.ruleId).toBe('err-1');
  });
  it('returns null when no match', () => {
    const e = parseLogLine('nothing here', 1);
    expect(matchRule(rules[0], e)).toBeNull();
  });
});

describe('matchRules', () => {
  it('returns all matching rules', () => {
    const e = parseLogLine('door opened, redirect to alt', 1);
    const ms = matchRules(e, rules);
    expect(ms.map(m => m.ruleId).sort()).toEqual(['door-1', 'reroute-1']);
  });
  it('skips invalid regex rules without crashing', () => {
    const bad: Rule = { id: 'bad', kind: 'door', pattern: '([', regex: true };
    const e = parseLogLine('anything', 1);
    expect(matchRules(e, [bad])).toEqual([]);
  });
});
