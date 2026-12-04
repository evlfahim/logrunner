export type LogSource = 'console' | 'network' | 'error' | 'system';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEvent {
  id: string;
  timestamp: number;
  source: LogSource;
  level: LogLevel;
  message: string;
  raw: string;
  data?: unknown;
}

let counter = 0;

function normalizeLevel(v: unknown): LogLevel {
  const s = String(v ?? '').toLowerCase();
  if (s === 'error' || s === 'err') return 'error';
  if (s === 'warn' || s === 'warning') return 'warn';
  if (s === 'debug' || s === 'log' || s === 'info') return s === 'debug' ? 'debug' : 'info';
  return 'info';
}

function normalizeSource(v: unknown): LogSource {
  const s = String(v ?? '').toLowerCase();
  if (s === 'network' || s === 'net' || s === 'fetch' || s === 'xhr') return 'network';
  if (s === 'error' || s === 'exception') return 'error';
  if (s === 'system') return 'system';
  return 'console';
}

export function parseLogLine(raw: string, now: number = Date.now()): LogEvent {
  const trimmed = raw.trim();
  const base = { id: `log-${++counter}-${now}`, timestamp: now, raw };
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const message = String(obj.message ?? obj.msg ?? obj.text ?? trimmed);
      return {
        ...base,
        source: normalizeSource(obj.source ?? obj.type),
        level: normalizeLevel(obj.level ?? obj.severity ?? obj.type),
        message,
        data: obj.data ?? obj,
      };
    } catch {
      // fall through to plain-text parsing
    }
  }
  const m = trimmed.match(/^\[(debug|info|warn|warning|error|err)\]\s*(.*)$/i);
  if (m) {
    return { ...base, source: 'console', level: normalizeLevel(m[1]), message: m[2] };
  }
  return { ...base, source: 'console', level: 'info', message: trimmed };
}
