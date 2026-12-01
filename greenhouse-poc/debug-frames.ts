import { chromium } from 'rebrowser-playwright';

async function main() {
  const url = 'https://boards.greenhouse.io/embed/job_app?token=7628522002';
  const browser = await chromium.launch({ headless: true });
  const page = await (await browser.newContext()).newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => undefined);

  console.log('URL:', page.url());
  console.log('Frames:');
  for (const frame of page.frames()) {
    const counts = await frame
      .evaluate(() => ({
        inputs: document.querySelectorAll('input').length,
        selects: document.querySelectorAll('select').length,
        textareas: document.querySelectorAll('textarea').length,
        forms: document.querySelectorAll('form').length,
        bodyTextStart: (document.body?.innerText ?? '').slice(0, 100).replace(/\n/g, ' | '),
      }))
      .catch((e) => ({ error: String(e).slice(0, 120) }));
    console.log(`  frame url=${frame.url()}`);
    console.log(`    ${JSON.stringify(counts)}`);
  }
  await browser.close();
}

void main();
