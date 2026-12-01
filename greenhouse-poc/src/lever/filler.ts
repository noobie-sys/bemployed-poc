import type { Locator, Page } from 'patchright';
import type { FormField } from './formExtractor';

export interface FillResult {
  filled: boolean;
  error?: string;
  skipped?: string;
}

export async function fillField(
  page: Page,
  field: FormField,
  answer: string,
): Promise<FillResult> {
  try {
    const locator = page.locator(field.selector).first();

    // Special handling for Lever location input to avoid triggering searchLocations hCaptcha
    if (field.id === 'location-input' || field.name === 'location') {
      return await fillLocationDirect(page, locator, answer);
    }

    switch (field.type) {
      case 'text':
      case 'email':
      case 'tel':
      case 'url':
      case 'textarea': {
        await locator.clear().catch(() => undefined);
        await locator.fill(answer);
        return { filled: true };
      }

      case 'select': {
        const answerLower = answer.toLowerCase();
        const option =
          field.options.find((o) => o.value === answer) ??
          field.options.find((o) => o.label.toLowerCase() === answerLower) ??
          field.options.find((o) => o.label.toLowerCase().includes(answerLower)) ??
          (/decline|not want|wish/i.test(answerLower)
            ? field.options.find((o) => /decline|not want|not wish|prefer not/i.test(o.label))
            : undefined);

        if (!option) return { filled: false, error: `no matching option for "${answer}"` };
        await locator.selectOption({ value: option.value });
        return { filled: true };
      }

      case 'radio': {
        const option =
          field.options.find((o) => o.value === answer || o.label.toLowerCase() === answer.toLowerCase()) ??
          field.options.find((o) => o.label.toLowerCase().includes(answer.toLowerCase()));

        if (!option) return { filled: false, error: `no matching radio option for "${answer}"` };
        await page.locator(option.selector).check();
        return { filled: true };
      }

      case 'checkbox': {
        if (answer === 'true' || answer === '1') {
          await locator.check().catch(async () => {
            await locator.click();
          });
        }
        return { filled: true };
      }

      case 'file': {
        try {
          await locator.setInputFiles(answer);
        } catch {
          const wrapper = locator.locator('..');
          await wrapper.click().catch(() => undefined);
          await locator.setInputFiles(answer).catch(() => undefined);
        }
        await page.waitForTimeout(2000);
        return { filled: true };
      }

      default:
        return { filled: false, skipped: `unsupported field type "${field.type}"` };
    }
  } catch (err) {
    return {
      filled: false,
      error: err instanceof Error ? (err.message.split('\n')[0] ?? err.message) : String(err),
    };
  }
}

async function fillLocationDirect(
  page: Page,
  locator: Locator,
  location: string,
): Promise<FillResult> {
  try {
    await locator.clear().catch(() => undefined);
    await locator.fill(location);

    await page.evaluate((locVal) => {
      // Unbind the Lever blur listener that clears location if dropdown wasn't clicked
      if (typeof (window as any).$ === 'function') {
        (window as any).$('input.location-input').off('blur');
        (window as any).$('input.location-input').off('keydown');
        (window as any).$('input.location-input').off('input');
      }
      const loc = document.querySelector('#location-input') as HTMLInputElement | null;
      if (loc) {
        loc.value = locVal;
        loc.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const selLoc = document.querySelector('#selected-location') as HTMLInputElement | null;
      if (selLoc) {
        const parts = locVal.split(',').map((s: string) => s.trim());
        const city = parts[0] || locVal;
        const country = parts[parts.length - 1] || '';
        selLoc.value = JSON.stringify({ city, country, displayName: locVal });
      }
      const dc = document.querySelector('.dropdown-container') as HTMLElement | null;
      if (dc) {
        dc.style.display = 'none';
      }
    }, location);

    return { filled: true };
  } catch (err) {
    return {
      filled: false,
      error: err instanceof Error ? err.message.split('\n')[0] : String(err),
    };
  }
}
