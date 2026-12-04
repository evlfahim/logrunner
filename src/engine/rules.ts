import type { LogEvent } from './log-event';

export type RuleKind = 'door' | 'reroute' | 'checkpoint';

export interface Rule {
  id: string;
  kind: RuleKind;
  pattern: string;      // regex source (case-insensitive) or plain substring
  target?: string;      // door id / reroute target / checkpoint id
  description?: string;
  regex?: boolean;      // treat pattern as regex (default: substring)
}

export interface RuleMatch {
  ruleId: string;
  kind: RuleKind;
  target?: string;
  eventId: string;
  matchedText: string;
  description?: string;
}

export function matchRule(rule: Rule, event: LogEvent): RuleMatch | null {
  const text = event.message;
  let matchedText: string | null = null;
  if (rule.regex) {
    const re = new RegExp(rule.pattern, 'i');
    const m = text.match(re);
    if (m) matchedText = m[0];
  } else {
    const idx = text.toLowerCase().indexOf(rule.pattern.toLowerCase());
    if (idx >= 0) matchedText = text.slice(idx, idx + rule.pattern.length);
  }
  if (matchedText === null) return null;
  return { ruleId: rule.id, kind: rule.kind, target: rule.target, eventId: event.id, matchedText, description: rule.description };
}

export function matchRules(event: LogEvent, rules: Rule[]): RuleMatch[] {
  const out: RuleMatch[] = [];
  for (const rule of rules) {
    try {
      const m = matchRule(rule, event);
      if (m) out.push(m);
    } catch {
      // invalid regex — skip rule rather than crash the stream
    }
  }
  return out;
}
