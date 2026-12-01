import type { Locator, Page } from 'patchright';
import type { HumanSession } from '../browser/humanBehavior';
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
  human?: HumanSession,
): Promise<FillResult> {
  try {
    const locator = page.locator(field.selector).first();
    const isThoughtful =
      field.type === 'textarea' ||
      answer.length > 60 ||
      /why|experience|describe|tell us|salary|notice/i.test(field.label);

    if (human) {
      await human.beforeField(isThoughtful);
    }

    const isReactSelect = await locator
      .evaluate((el) =>
        Boolean(
          el.classList?.contains('select__input') ||
            el.closest('.select-shell, .select__control, .select__container'),
        ),
      )
      .catch(() => false);

    if (isReactSelect) {
      return await fillReactSelectNaturally(page, locator, field, answer, human);
    }

    switch (field.type) {
      case 'text':
      case 'email':
      case 'tel':
      case 'url':
      case 'textarea': {
        const isSensitive =
          field.type === 'tel' ||
          field.type === 'email' ||
          field.type === 'url' ||
          /phone|email|website|linkedin|url/i.test(field.label || field.name);
        if (human) {
          await human.typeNaturally(page, locator, answer, isSensitive);
        } else {
          await locator.fill(answer);
        }
        return { filled: true };
      }
      case 'select': {
        if (human) {
          return await human.selectNaturally(page, locator, field, answer);
        }
        const option =
          field.options.find((o) => o.value === answer) ??
          field.options.find((o) => o.label.toLowerCase() === answer.toLowerCase()) ??
          field.options.find((o) => o.label.toLowerCase().includes(answer.toLowerCase()));
        if (!option) return { filled: false, error: `no matching option for "${answer}"` };
        await locator.selectOption({ value: option.value });
        return { filled: true };
      }
      case 'radio': {
        if (human) {
          return await human.checkRadioNaturally(page, field, answer);
        }
        const option =
          field.options.find((o) => o.value === answer || o.label.toLowerCase() === answer.toLowerCase()) ??
          field.options.find((o) => o.label.toLowerCase().includes(answer.toLowerCase()));
        if (!option) return { filled: false, error: `no matching radio option for "${answer}"` };
        await page.locator(option.selector).check();
        return { filled: true };
      }
      case 'checkbox': {
        if (answer === 'true') {
          if (human) {
            await human.hoverAndClick(page, locator);
          } else {
            await locator.check();
          }
        }
        return { filled: true };
      }
      case 'file': {
        if (human) {
          const wrapper = page.locator(field.selector).locator('..');
          const attachBtn = page.locator(`button:has-text("Attach"), [data-qa="btn-upload"]`).first();
          const target = (await attachBtn.count()) > 0 ? attachBtn : wrapper;
          await human.hoverNaturally(page, target);
        }
        try {
          await locator.setInputFiles(answer);
        } catch {
          const wrapper = page.locator(field.selector).locator('..');
          await wrapper.click().catch(() => undefined);
          try {
            await locator.setInputFiles(answer);
          } catch {
            /* ignore */
          }
        }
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

async function fillReactSelectNaturally(
  page: Page,
  locator: Locator,
  field: FormField,
  answer: string,
  human?: HumanSession,
): Promise<FillResult> {
  try {
    const control = page.locator('.select__control').filter({ has: locator }).first();
    const targetControl =
      (await control.count()) > 0
        ? control
        : locator
            .locator(
              'xpath=ancestor::*[contains(@class, "select__control") or contains(@class, "select-shell")]',
            )
            .first();

    await targetControl.scrollIntoViewIfNeeded().catch(() => undefined);
    await page.waitForTimeout(200);

    // Click toggle button or control to visibly open the dropdown menu
    const shell = locator.locator('xpath=ancestor::*[contains(@class, "select-shell")]').first();
    const toggleBtn = shell.locator('button[aria-label="Toggle flyout"], button[class*="icon-button"]').first();

    if ((await toggleBtn.count()) > 0) {
      if (human) {
        await human.hoverAndClick(page, toggleBtn);
      } else {
        await toggleBtn.click();
      }
    } else {
      const box = await targetControl.boundingBox();
      if (box) {
        const clickX = box.x + box.width - Math.min(20, box.width * 0.08);
        const clickY = box.y + box.height / 2;
        if (human) {
          await human.moveCursorNaturally(page, clickX, clickY);
          await human.jiggle(page, clickX, clickY);
        }
        await page.mouse.click(clickX, clickY);
      } else {
        await targetControl.click({ force: true }).catch(() => undefined);
      }
    }

    await page.waitForTimeout(100);

    const isCountry = /country/i.test(field.label || field.name || field.selector);
    if (isCountry) {
      try {
        if (human) {
          await human.typeNaturally(page, locator, answer, true);
        } else {
          await locator.fill(answer).catch(() => locator.type(answer));
        }
        await page.waitForTimeout(100);
      } catch {
        // ignore
      }
    }

    // Look for matching option in the opened menu
    let option: Locator;
    if (isCountry) {
      option = page
        .locator('.select__option')
        .filter({ hasText: new RegExp(`^${answer}\\b`, 'i') })
        .first();
    } else if (/^\d+$/.test(answer.trim())) {
      const num = parseInt(answer.trim(), 10);
      const allOptLocators = page.locator('.select__option');
      const count = await allOptLocators.count();
      let matchedIdx = -1;
      for (let i = 0; i < count; i++) {
        const text = (await allOptLocators.nth(i).innerText()).trim();
        const m = text.match(/^(\d+)\s*[-to]+\s*(\d+)$/i);
        if (m) {
          const min = parseInt(m[1], 10);
          const max = parseInt(m[2], 10);
          if (num >= min && num <= max) {
            matchedIdx = i;
            break;
          }
        }
        if (text === String(num)) {
          matchedIdx = i;
          break;
        }
      }
      option =
        matchedIdx >= 0
          ? allOptLocators.nth(matchedIdx)
          : page.locator('.select__option', { hasText: answer }).first();
    } else {
      const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exactOption = page
        .locator('.select__option')
        .filter({ hasText: new RegExp(`(^|\\b)${escaped}(\\b|$)`, 'i') })
        .first();

      option =
        (await exactOption.count()) > 0
          ? exactOption
          : page.locator('.select__option', { hasText: answer }).first();
    }

    if ((await option.count()) > 0) {
      if (human) {
        await human.hoverAndClick(page, option);
      } else {
        await option.click();
      }
      await page.waitForTimeout(400);
      return { filled: true };
    }

    // Fallback: commit filter with Enter
    await page.keyboard.press('Enter').catch(() => undefined);
    await page.waitForTimeout(300);
    return { filled: true };
  } catch (err) {
    return {
      filled: false,
      error: err instanceof Error ? (err.message.split('\n')[0] ?? err.message) : String(err),
    };
  }
}

