import { describe, it, expect } from 'vitest';
import { parseLogLine } from '../src/engine/log-event';

describe('parseLogLine', () => {
  it('parses plain text as console info', () => {
    const e = parseLogLine('hello world', 1000);
    expect(e.source).toBe('console');
    expect(e.level).toBe('info');
    expect(e.message).toBe('hello world');
    expect(e.timestamp).toBe(1000);
  });
  it('parses bracketed level prefix', () => {
    const e = parseLogLine('[error] boom', 1000);
    expect(e.level).toBe('error');
    expect(e.message).toBe('boom');
  });
  it('parses JSON lines with source/level/message', () => {
    const e = parseLogLine('{"source":"network","level":"warn","message":"slow request"}', 1000);
    expect(e.source).toBe('network');
    expect(e.level).toBe('warn');
    expect(e.message).toBe('slow request');
  });
  it('falls back to plain text on invalid JSON', () => {
    const e = parseLogLine('{not json', 1000);
    expect(e.message).toBe('{not json');
  });
  it('assigns unique ids', () => {
    const a = parseLogLine('a'); const b = parseLogLine('b');
    expect(a.id).not.toBe(b.id);
  });
});
