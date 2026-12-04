import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { startServer } from '../src/ui/server';

describe('frontend smoke (SSE + timeline scrubber)', () => {
  let browser: Browser;
  let close: () => Promise<void>;
  let base: string;

  beforeAll(async () => {
    const s = await startServer({ port: 0 });
    close = s.close;
    base = `http://127.0.0.1:${s.port}`;
    browser = await chromium.launch();
  }, 60000);

  afterAll(async () => {
    await browser?.close();
    await close?.();
  });

  it('renders, feeds via form, SSE updates stream, scrubber updates timeline', async () => {
    const page = await browser.newPage();
    await page.goto(base, { waitUntil: 'networkidle' });

    // initial render
    expect(await page.locator('#stream').isVisible()).toBe(true);

    // feed a line through the form
    await page.fill('#feed-input', 'door opened');
    await page.click('#feed-form button[type=submit]');

    // SSE should trigger refresh; stream should show the line
    await page.waitForFunction(() => document.querySelectorAll('#stream .line').length >= 1, null, { timeout: 10000 });
    const streamText = await page.locator('#stream').innerText();
    expect(streamText).toContain('door opened');

    // feed a second line
    await page.fill('#feed-input', 'redirect to hall');
    await page.click('#feed-form button[type=submit]');
    await page.waitForFunction(() => document.querySelectorAll('#stream .line').length >= 2, null, { timeout: 10000 });

    // timeline info shows latest line
    const info = await page.locator('#timeline-info').innerText();
    expect(info).toContain('redirect to hall');

    // scrub to line 0
    await page.locator('#scrub').evaluate((el: HTMLInputElement) => {
      el.value = '0';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const t = document.querySelector('#timeline-info')?.textContent ?? '';
      return t.includes('door opened');
    }, null, { timeout: 10000 });

    // scrubber max reflects history length
    const max = await page.locator('#scrub').getAttribute('max');
    expect(Number(max)).toBe(1);

    // doors rendered
    const doors = await page.locator('#doors .door').count();
    expect(doors).toBeGreaterThan(0);

    await page.close();
  }, 60000);
});
