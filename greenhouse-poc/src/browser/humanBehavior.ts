import type { Locator, Page } from 'patchright';
import type { FormField } from '../greenhouse/formExtractor';

export interface HumanConfig {
  minFieldWaitMs: number;
  maxFieldWaitMs: number;
  readingPauseMinMs: number;
  readingPauseMaxMs: number;
  sectionPauseMinMs: number;
  sectionPauseMaxMs: number;
  randomStopMinMs: number;
  randomStopMaxMs: number;
  thoughtfulExtraMinMs: number;
  thoughtfulExtraMaxMs: number;
}

export const DEFAULT_HUMAN_CONFIG: HumanConfig = {
  minFieldWaitMs: 0,
  maxFieldWaitMs: 0,
  readingPauseMinMs: 0,
  readingPauseMaxMs: 0,
  sectionPauseMinMs: 0,
  sectionPauseMaxMs: 0,
  randomStopMinMs: 0,
  randomStopMaxMs: 0,
  thoughtfulExtraMinMs: 0,
  thoughtfulExtraMaxMs: 0,
};

export const HUMAN_FORM_CONFIG: HumanConfig = {
  minFieldWaitMs: 2000,
  maxFieldWaitMs: 5000,
  readingPauseMinMs: 5000,
  readingPauseMaxMs: 8000,
  sectionPauseMinMs: 3000,
  sectionPauseMaxMs: 6000,
  randomStopMinMs: 10000,
  randomStopMaxMs: 20000,
  thoughtfulExtraMinMs: 2000,
  thoughtfulExtraMaxMs: 4000,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const ADJACENT_KEYS: Record<string, string> = {
  a: 's', b: 'v', c: 'x', d: 'f', e: 'w', f: 'g', g: 'h', h: 'j',
  i: 'u', j: 'k', k: 'l', l: 'k', m: 'n', n: 'b', o: 'p', p: 'o',
  q: 'w', r: 'e', s: 'a', t: 'r', u: 'y', v: 'c', w: 'q', x: 'z',
  y: 't', z: 'x',
  A: 'S', B: 'V', C: 'X', D: 'F', E: 'W', F: 'G', G: 'H', H: 'J',
  I: 'U', J: 'K', K: 'L', L: 'K', M: 'N', N: 'B', O: 'P', P: 'O',
  Q: 'W', R: 'E', S: 'A', T: 'R', U: 'Y', V: 'C', W: 'Q', X: 'Z',
  Y: 'T', Z: 'X',
  '1': '2', '2': '3', '3': '4', '4': '5', '5': '6',
  '6': '7', '7': '8', '8': '9', '9': '0', '0': '9',
};

function getAdjacentKey(char: string): string {
  return ADJACENT_KEYS[char] ?? (char.toLowerCase() === 'a' ? 's' : 'e');
}

export class HumanSession {
  private fieldCounter = 0;
  private randomStopCount = 0;
  private readonly maxRandomStops: number;
  private typoIntroduced = false;
  private cursorX = 250;
  private cursorY = 150;

  constructor(private readonly config: HumanConfig = DEFAULT_HUMAN_CONFIG) {
    this.maxRandomStops = Math.random() < 0.5 ? 1 : 2;
  }

  /**
   * Pacing pause before interacting with any field.
   * Handles:
   * - 2 to 5 second standard pause
   * - Never back-to-back without pause
   * - Roughly 1 in 5 fields: 5 to 8 second reading/thinking pause
   * - Thoughtful fields: additional 2 to 4 seconds
   * - Random stops (1 to 2 times per form): 10 to 20 seconds complete pause
   */
  async beforeField(isThoughtful = false): Promise<void> {
    this.fieldCounter++;
    if (this.config.minFieldWaitMs <= 0 && this.config.maxFieldWaitMs <= 0) {
      return;
    }

    const isStopCheckpoint =
      this.randomStopCount < this.maxRandomStops &&
      (this.fieldCounter === 3 || this.fieldCounter === 8 || Math.random() < 0.2);

    if (isStopCheckpoint && this.config.randomStopMaxMs > 0) {
      const stopDuration = randomBetween(this.config.randomStopMinMs, this.config.randomStopMaxMs);
      this.randomStopCount++;
      if (stopDuration > 0) await sleep(stopDuration);
    }

    const isReadingPause =
      (this.fieldCounter % 5 === 0 || Math.random() < 0.2) && this.config.readingPauseMaxMs > 0;
    let baseWait = isReadingPause
      ? randomBetween(this.config.readingPauseMinMs, this.config.readingPauseMaxMs)
      : randomBetween(this.config.minFieldWaitMs, this.config.maxFieldWaitMs);

    if (isThoughtful && this.config.thoughtfulExtraMaxMs > 0) {
      baseWait += randomBetween(this.config.thoughtfulExtraMinMs, this.config.thoughtfulExtraMaxMs);
    }

    if (baseWait > 0) {
      await sleep(baseWait);
    }
  }

  /**
   * Section pause between form sections (3-6 seconds per AGENTS.md).
   */
  async pauseBetweenSections(page: Page): Promise<void> {
    await this.moveToNeutral(page);
    if (this.config.sectionPauseMaxMs > 0) {
      const pause = randomBetween(this.config.sectionPauseMinMs, this.config.sectionPauseMaxMs);
      if (pause > 0) await sleep(pause);
    }
  }

  /**
   * Move mouse to target coordinates with natural intermediate steps.
   */
  async moveCursorNaturally(page: Page, targetX: number, targetY: number): Promise<void> {
    const steps = randomBetween(15, 25);
    await page.mouse.move(targetX, targetY, { steps }).catch(() => undefined);
    this.cursorX = targetX;
    this.cursorY = targetY;
  }

  /**
   * Mouse jiggle (small random movements within a few pixels while hovering).
   */
  async jiggle(page: Page, centerX: number, centerY: number): Promise<void> {
    const count = randomBetween(2, 4);
    for (let i = 0; i < count; i++) {
      const jx = centerX + randomBetween(-3, 3);
      const jy = centerY + randomBetween(-3, 3);
      await page.mouse.move(jx, jy, { steps: randomBetween(3, 6) }).catch(() => undefined);
      await sleep(randomBetween(40, 90));
    }
    this.cursorX = centerX;
    this.cursorY = centerY;
  }

  /**
   * Hover over an element with natural movement and jitter.
   */
  async hoverNaturally(page: Page, locator: Locator): Promise<{ x: number; y: number } | null> {
    try {
      await locator.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
      const box = await locator.boundingBox();
      if (!box) {
        return null;
      }
      const targetX = box.x + box.width / 2;
      const targetY = box.y + box.height / 2;
      await this.moveCursorNaturally(page, targetX, targetY);
      await this.jiggle(page, targetX, targetY);
      return { x: targetX, y: targetY };
    } catch {
      return null;
    }
  }

  /**
   * Click element naturally: hover first, brief pause, then click.
   */
  async hoverAndClick(page: Page, locator: Locator): Promise<boolean> {
    try {
      await this.hoverNaturally(page, locator);
      await sleep(randomBetween(120, 250));
      await locator.click({ timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Move cursor to a neutral area (middle of page or near scrollbar).
   */
  async moveToNeutral(page: Page): Promise<void> {
    const targetX = 800 + randomBetween(-50, 50);
    const targetY = 350 + randomBetween(-50, 50);
    await this.moveCursorNaturally(page, targetX, targetY);
  }

  /**
   * Smoothly scroll page in small increments.
   */
  async smoothScroll(page: Page, deltaY: number): Promise<void> {
    const chunks = Math.max(1, Math.round(Math.abs(deltaY) / 35));
    const step = deltaY / chunks;
    for (let i = 0; i < chunks; i++) {
      await page.mouse.wheel(0, step).catch(() => undefined);
      await sleep(randomBetween(30, 70));
    }
  }

  /**
   * Natural typing with per-keystroke delay (50-150ms) and occasional typo correction.
   */
  async typeNaturally(
    page: Page,
    locator: Locator,
    text: string,
    preventTypo = false,
  ): Promise<void> {
    try {
      await this.hoverNaturally(page, locator);
      await sleep(randomBetween(100, 200));
      await locator.click({ timeout: 5000 });
      await sleep(randomBetween(80, 160));

      const shouldTypo =
        !this.typoIntroduced &&
        !preventTypo &&
        text.length >= 6 &&
        Math.random() < 0.3;

      const typoIndex = shouldTypo ? randomBetween(2, Math.min(6, text.length - 2)) : -1;

      for (let i = 0; i < text.length; i++) {
        if (i === typoIndex) {
          const wrongChar = getAdjacentKey(text[i]);
          await page.keyboard.type(wrongChar, { delay: randomBetween(60, 130) });
          await sleep(randomBetween(180, 320));
          await page.keyboard.press('Backspace');
          await sleep(randomBetween(120, 220));
          this.typoIntroduced = true;
        }
        await page.keyboard.type(text[i], { delay: randomBetween(50, 150) });
      }
    } catch {
      await locator.fill(text).catch(() => undefined);
    }
  }

  /**
   * Dropdown selection with reading pause before selecting.
   */
  async selectNaturally(
    page: Page,
    locator: Locator,
    field: FormField,
    answer: string,
  ): Promise<{ filled: boolean; error?: string }> {
    const answerLower = answer.toLowerCase();
    const option =
      field.options.find((o) => o.value === answer) ??
      field.options.find((o) => o.label.toLowerCase() === answerLower) ??
      field.options.find((o) => o.label.toLowerCase().includes(answerLower)) ??
      (/decline|not want|wish/i.test(answerLower)
        ? field.options.find((o) => /decline|not want|not wish|prefer not/i.test(o.label))
        : undefined);

    if (!option) {
      return { filled: false, error: `no matching option for "${answer}"` };
    }

    await this.hoverNaturally(page, locator);
    // Selection pause as if reading the options
    await sleep(randomBetween(800, 1600));
    await locator.selectOption({ value: option.value });
    return { filled: true };
  }

  /**
   * Radio selection with reading pause before checking.
   */
  async checkRadioNaturally(
    page: Page,
    field: FormField,
    answer: string,
  ): Promise<{ filled: boolean; error?: string }> {
    const option =
      field.options.find((o) => o.value === answer || o.label.toLowerCase() === answer.toLowerCase()) ??
      field.options.find((o) => o.label.toLowerCase().includes(answer.toLowerCase()));

    if (!option) {
      return { filled: false, error: `no matching radio option for "${answer}"` };
    }

    const radioLocator = page.locator(option.selector).first();
    await this.hoverNaturally(page, radioLocator);
    // Selection pause as if reading the options
    await sleep(randomBetween(700, 1500));
    await radioLocator.check().catch(async () => {
      await radioLocator.click();
    });

    return { filled: true };
  }
}
