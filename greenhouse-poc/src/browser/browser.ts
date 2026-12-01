import { chromium, type Browser, type BrowserContext, type Page } from 'patchright';

export interface BrowserSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
}

export async function launchBrowser(headless: boolean): Promise<BrowserSession> {
  // patchright patches Chrome at the binary level — no manual stealth overrides needed.
  // `channel: 'chrome'` tells patchright to use its own patched Chromium build.
  const browser = await chromium.launch({
    headless,
    channel: 'chrome',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--window-size=1280,900',
      '--lang=en-US,en',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
    extraHTTPHeaders: {
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });

  const page = await context.newPage();
  return { browser, context, page };
}
