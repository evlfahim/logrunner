import type { Page } from 'playwright';
import { parseLogLine, matchRules, type LogEvent, type Rule, type RuleMatch } from '../engine';
import type { PathMachine } from '../engine';

export interface CapturedLine {
  event: LogEvent;
  matches: RuleMatch[];
}

export interface BrowserCaptureOptions {
  rules: Rule[];
  pathMachine?: PathMachine;
  onLine?: (line: CapturedLine) => void;
}

/**
 * Streams console/network/error events from a Playwright page into the engine.
 * The engine stays DOM-free; this module is the only Playwright-aware piece.
 */
export class BrowserCapture {
  private page: Page;
  private rules: Rule[];
  private pathMachine?: PathMachine;
  private onLine?: (line: CapturedLine) => void;
  private listeners: Array<[string, (...args: any[]) => void]> = [];
  private started = false;

  constructor(page: Page, opts: BrowserCaptureOptions) {
    this.page = page;
    this.rules = opts.rules;
    this.pathMachine = opts.pathMachine;
    this.onLine = opts.onLine;
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    const onConsole = (msg: any) => {
      const level = msg.type() === 'error' ? 'error' : msg.type() === 'warning' ? 'warn' : 'info';
      this.handle(`[${level}] ${msg.text()}`, 'console');
    };
    const onPageError = (err: Error) => this.handle(`[error] ${err.message}`, 'error');
    const onRequestFailed = (req: any) =>
      this.handle(JSON.stringify({ source: 'network', level: 'warn', message: `request failed: ${req.method()} ${req.url()}`, data: { failure: req.failure()?.errorText } }), 'network');
    const onResponse = (res: any) => {
      const status = res.status();
      if (status >= 400) {
        this.handle(JSON.stringify({ source: 'network', level: status >= 500 ? 'error' : 'warn', message: `HTTP ${status} ${res.request().method()} ${res.url()}` }), 'network');
      }
    };

    this.page.on('console', onConsole);
    this.page.on('pageerror', onPageError);
    this.page.on('requestfailed', onRequestFailed);
    this.page.on('response', onResponse);
    this.listeners = [
      ['console', onConsole],
      ['pageerror', onPageError],
      ['requestfailed', onRequestFailed],
      ['response', onResponse],
    ];
  }

  stop(): void {
    if (!this.started) return;
    for (const [evt, fn] of this.listeners) this.page.off(evt as any, fn as any);
    this.listeners = [];
    this.started = false;
  }

  /** Feed a raw line directly (also used by dry-run mode). */
  handle(raw: string, source?: string): CapturedLine {
    const event = parseLogLine(raw);
    if (source && event.source === 'console') event.source = source as LogEvent['source'];
    const matches = matchRules(event, this.rules);
    if (this.pathMachine && matches.length) this.pathMachine.applyMatches(matches, event.timestamp);
    const line = { event, matches };
    this.onLine?.(line);
    return line;
  }
}

export async function capturePage(page: Page, opts: BrowserCaptureOptions): Promise<BrowserCapture> {
  const cap = new BrowserCapture(page, opts);
  cap.start();
  return cap;
}
