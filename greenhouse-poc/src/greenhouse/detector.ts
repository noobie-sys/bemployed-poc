import type { Page } from 'patchright';

export interface ChallengeDetection {
  blocked: boolean;
  reason?: string;
}

export async function detectChallenge(page: Page): Promise<ChallengeDetection> {
  const signals = await page.evaluate(() => {
    const bodyText = (document.body?.innerText ?? '').toLowerCase();
    let visibleCaptcha = false;

    // Check for visible challenge frames (recaptcha bframe, hcaptcha challenge, etc.)
    const iframes = document.querySelectorAll(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[src*="challenges"]',
    );
    for (const iframe of Array.from(iframes)) {
      const src = iframe.getAttribute('src') ?? '';
      // Invisible anchor iframes are not challenges that appeared
      if (src.includes('size=invisible') && !src.includes('bframe')) {
        continue;
      }
      const style = window.getComputedStyle(iframe);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        continue;
      }
      const rect = iframe.getBoundingClientRect();
      // An interactive challenge dialog or box has meaningful visible dimensions
      if (rect.width > 120 && rect.height > 120) {
        visibleCaptcha = true;
        break;
      }
    }

    // Check for visible captcha container widgets
    const widgets = document.querySelectorAll('.g-recaptcha, .h-captcha, .cf-turnstile');
    for (const widget of Array.from(widgets)) {
      const style = window.getComputedStyle(widget);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = widget.getBoundingClientRect();
      if (rect.width > 50 && rect.height > 50) {
        // If widget contains a visible interactive checkbox/iframe
        if (widget.querySelector('iframe')) {
          visibleCaptcha = true;
          break;
        }
      }
    }

    return {
      visibleCaptcha,
      cloudflare:
        !!document.querySelector('#challenge-form, .cf-browser-verification, #cf-challenge-running') ||
        (bodyText.includes('checking your browser') && bodyText.includes('cloudflare')),
      humanVerification:
        /verify you are human|are you a robot|complete the security check|human verification required/.test(
          bodyText,
        ),
    };
  });

  const hit = Object.entries(signals).find(([, value]) => Boolean(value));
  return hit ? { blocked: true, reason: hit[0] } : { blocked: false };
}

export async function isGreenhousePage(page: Page): Promise<boolean> {
  if (/greenhouse\.io/i.test(page.url())) return true;
  return page.evaluate(() => {
    const html = document.documentElement.innerHTML;
    const bodyText = document.body?.innerText ?? '';
    return (
      (/powered by greenhouse/i.test(bodyText) || /greenhouse/i.test(html)) &&
      !!document.querySelector('form')
    );
  });
}

export async function detectClosedJob(page: Page): Promise<boolean> {
  const bodyText = ((await page.textContent('body').catch(() => '')) ?? '').toLowerCase();
  return /no longer (available|open|accepting)|job (not found|has expired|is closed)|position has been filled|page not found/.test(
    bodyText,
  );
}
