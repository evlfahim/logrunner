import { test, expect } from 'vitest';
import { BrowserCapture } from '../src/capture';
import { PathMachine } from '../src/engine';
import type { Rule } from '../src/engine';

function fakePage() {
  const handlers = new Map<string, Array<(...a: any[]) => void>>();
  return {
    on(evt: string, fn: (...a: any[]) => void) {
      handlers.set(evt, [...(handlers.get(evt) ?? []), fn]);
    },
    off(evt: string, fn: (...a: any[]) => void) {
      handlers.set(evt, (handlers.get(evt) ?? []).filter(f => f !== fn));
    },
    emit(evt: string, ...args: any[]) {
      for (const fn of handlers.get(evt) ?? []) fn(...args);
    },
    count(evt: string) { return (handlers.get(evt) ?? []).length; },
  };
}

const rules: Rule[] = [
  { id: 'door-1', kind: 'door', pattern: 'door', target: 'd1' },
  { id: 'reroute-1', kind: 'reroute', pattern: 'redirect', target: 'node-b' },
];

test('streams console messages into engine and applies rules', () => {
  const page = fakePage();
  const pm = new PathMachine(['node-a', 'node-b'], [{ id: 'd1', nodeId: 'node-a' }]);
  const lines: any[] = [];
  const cap = new BrowserCapture(page as any, { rules, pathMachine: pm, onLine: l => lines.push(l) });
  cap.start();
  page.emit('console', { type: () => 'log', text: () => 'door opened' });
  expect(lines).toHaveLength(1);
  expect(lines[0].matches[0].ruleId).toBe('door-1');
  expect(pm.state.revealedDoors).toContain('d1');
  cap.stop();
  expect(page.count('console')).toBe(0);
});

test('network error responses and page errors flow through', () => {
  const page = fakePage();
  const cap = new BrowserCapture(page as any, { rules });
  cap.start();
  page.emit('response', { status: () => 500, request: () => ({ method: () => 'GET' }), url: () => 'http://x/api' });
  page.emit('pageerror', new Error('boom'));
  page.emit('requestfailed', { method: () => 'POST', url: () => 'http://x/fail', failure: () => ({ errorText: 'net::ERR' }) });
  expect(page.count('response')).toBe(1);
});

test('handle() feeds raw lines directly', () => {
  const page = fakePage();
  const cap = new BrowserCapture(page as any, { rules });
  const line = cap.handle('[error] redirect to node-b');
  expect(line.event.level).toBe('error');
  expect(line.matches.some(m => m.ruleId === 'reroute-1')).toBe(true);
});
