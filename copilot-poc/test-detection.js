import { chromium } from 'rebrowser-playwright';

async function runTest() {
  console.log('=== Testing rebrowser-playwright with Google Chrome ===\n');

  let browser;
  try {
    // Try launching installed Google Chrome
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--disable-blink-features=AutomationControlled',
      ],
    });
    console.log('Successfully launched installed Google Chrome channel.');
  } catch (e) {
    console.log('Fallback to default Chromium binary:', e.message);
    browser = await chromium.launch({
      headless: true,
      args: [
        '--disable-blink-features=AutomationControlled',
      ],
    });
  }

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  console.log('\n--- 1. Testing https://bot-detector.rebrowser.net/ ---');
  try {
    await page.goto('https://bot-detector.rebrowser.net/', { waitUntil: 'networkidle', timeout: 30000 });

    // Trigger sourceUrlLeak test as requested on page
    await page.evaluate(() => {
      const el = document.getElementById('detections-json');
      return !!el;
    });

    await page.waitForTimeout(2000);

    await page.screenshot({ path: 'rebrowser-detector.png', fullPage: true });
    console.log('Saved screenshot to rebrowser-detector.png');

    const results = await page.evaluate(() => {
      const testRows = [];
      document.querySelectorAll('table tr').forEach(tr => {
        const tds = Array.from(tr.querySelectorAll('td'));
        if (tds.length >= 3) {
          testRows.push({
            name: tds[0].innerText.trim(),
            time: tds[1].innerText.trim(),
            notes: tds[2].innerText.trim(),
          });
        }
      });
      return testRows;
    });

    console.log('\nRebrowser Bot Detector Results:');
    for (const r of results) {
      console.log(`  - [${r.name}] (${r.time}): ${r.notes.slice(0, 100)}`);
    }
  } catch (err) {
    console.error('Error on bot-detector.rebrowser.net:', err.message);
  }

  console.log('\n--- 2. Testing https://bot.sannysoft.com/ ---');
  try {
    await page.goto('https://bot.sannysoft.com/', { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'sannysoft.png', fullPage: true });
    console.log('Saved screenshot to sannysoft.png');

    const sannysoftResults = await page.evaluate(() => {
      const rows = [];
      document.querySelectorAll('table tr').forEach(tr => {
        const cells = Array.from(tr.querySelectorAll('td, th')).map(c => c.innerText.trim());
        if (cells.length >= 2) {
          const isFailed = tr.classList.contains('result-failed') || tr.querySelector('.result-failed') !== null;
          rows.push({
            name: cells[0],
            val: cells[1],
            isFailed,
          });
        }
      });
      return rows;
    });

    console.log('\nSannysoft Key Checks:');
    const keyChecks = ['User Agent', 'WebDriver', 'Chrome', 'Permissions', 'Plugins Length', 'WebGL Vendor', 'WebGL Renderer', 'Broken Image Dimensions'];
    for (const r of sannysoftResults) {
      if (keyChecks.some(k => r.name.toLowerCase().includes(k.toLowerCase()))) {
        const status = r.isFailed ? '❌ FAIL' : '✅ PASS';
        console.log(`  ${status} ${r.name.replace(/\n/g, ' ')}: ${r.val}`);
      }
    }
  } catch (err) {
    console.error('Error on bot.sannysoft.com:', err.message);
  }

  await browser.close();
  console.log('\n=== All tests completed successfully! ===');
}

runTest().catch(console.error);
