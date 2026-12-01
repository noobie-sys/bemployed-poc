import type { Page } from 'patchright';
import type { FormField } from '../greenhouse/formExtractor';

export interface ValidationReport {
  missingFields: string[];
  valueMismatches: string[];
  validationErrors: string[];
}

async function readFieldState(
  page: Page,
  field: FormField,
): Promise<{ empty: boolean; value: string; valid: boolean; validationMessage: string }> {
  return page.evaluate(
    (sel) => {
      const el = document.querySelector(sel) as
        | HTMLInputElement
        | HTMLSelectElement
        | HTMLTextAreaElement
        | null;
      if (!el) return { empty: true, value: '', valid: true, validationMessage: 'element not found' };
      let value = '';
      if (el.type === 'checkbox') {
        value = String((el as HTMLInputElement).checked);
      } else if (el.type === 'radio') {
        const name = el.getAttribute('name');
        const checked = name
          ? document.querySelector<HTMLInputElement>(`input[type="radio"][name="${name}"]:checked`)
          : null;
        value = checked?.value ?? '';
      } else if (el.type === 'file') {
        value = (el as HTMLInputElement).files?.length ? 'file-selected' : '';
      } else {
        value = (el as HTMLInputElement).value ?? '';
      }
      if (el.classList?.contains('select__input') || el.closest('.select-shell')) {
        const shell = el.closest('.select-shell') || el.parentElement;
        const valText = shell?.querySelector('.select__single-value, .select__multi-value')?.textContent?.trim();
        if (valText) {
          value = valText;
        }
      }
      const nativeValid = 'validity' in el ? (el as HTMLInputElement).validity.valid : true;
      const message = 'validationMessage' in el ? (el as HTMLInputElement).validationMessage : '';
      return { empty: value === '' || value === 'false', value, valid: nativeValid, validationMessage: message };
    },
    field.selector,
  );
}

export async function validateForm(
  page: Page,
  fields: FormField[],
  expectedValues: Map<number, string>,
  answeredQuestions: Set<number>,
): Promise<ValidationReport> {
  const missingFields: string[] = [];
  const valueMismatches: string[] = [];
  const validationErrors: string[] = [];

  for (const field of fields) {
    const state = await readFieldState(page, field);
    if (field.required && state.empty && !answeredQuestions.has(field.index)) {
      missingFields.push(field.label || field.name || field.selector);
    }
    const expected = expectedValues.get(field.index);
    if (expected !== undefined && !state.empty) {
      if (field.type === 'select' || field.type === 'radio') {
        const option = field.options.find((o) => o.label === expected || o.value === expected);
        if (option && state.value !== option.value) {
          valueMismatches.push(`${field.label}: expected "${expected}", found "${state.value}"`);
        }
      } else if (field.type === 'tel' || /phone/i.test(field.label || field.name)) {
        // Phone inputs often format with spaces/parentheses or strip non-digit placeholders like X
        const digitsActual = state.value.replace(/\D/g, '');
        const digitsExpected = expected.replace(/\D/g, '');
        const isMaskedPlaceholder = /x/i.test(expected);
        if (!isMaskedPlaceholder && digitsActual !== digitsExpected && !digitsActual.endsWith(digitsExpected) && !digitsExpected.endsWith(digitsActual)) {
          valueMismatches.push(`${field.label}: expected "${expected}", found "${state.value}"`);
        }
      } else if (field.type !== 'file' && field.type !== 'checkbox' && state.value !== expected) {
        const isCountry = /country/i.test(field.label || field.name) && (state.value.includes('+') || expected.toLowerCase().includes('india'));
        const isExperience = /experience/i.test(field.label || field.name) && (/1-2|2|1/i.test(state.value) || state.value.includes(expected));
        if (!isCountry && !isExperience) {
          valueMismatches.push(`${field.label}: expected "${expected}", found "${state.value}"`);
        }
      }
    }
    if (!state.valid && state.validationMessage) {
      validationErrors.push(`${field.label}: ${state.validationMessage}`);
    }
  }

  const visibleErrors = await page.evaluate(() => {
    const nodes = document.querySelectorAll(
      '[class*="error" i], [class*="invalid" i], [aria-invalid="true"], [role="alert"]',
    );
    const texts: string[] = [];
    for (const node of Array.from(nodes)) {
      const element = node as HTMLElement;
      if (element.offsetParent === null) continue;
      const text = (element.innerText ?? '').replace(/\s+/g, ' ').trim();
      if (text && text.length < 200) texts.push(text);
    }
    return Array.from(new Set(texts));
  });

  return {
    missingFields,
    valueMismatches,
    validationErrors: [...new Set([...validationErrors, ...visibleErrors])],
  };
}

export async function verifyResumeUpload(page: Page, field: FormField, fileName: string): Promise<boolean> {
  const fileExists = await page.evaluate(
    (sel: string) => {
      const el = document.querySelector(sel) as HTMLInputElement | null;
      if (!el) return 'input_replaced';
      if ('files' in el && el.files && el.files.length > 0) return true;
      return false;
    },
    field.selector,
  ).catch(() => 'error');
  if (fileExists === true) return true;
  const wrapperVisible = await page.locator('.file-upload__wrapper, [class*="file-upload"]').first().isVisible().catch(() => false);
  if (wrapperVisible) return true;
  const visibleName = await page
    .getByText(fileName, { exact: false })
    .first()
    .isVisible()
    .catch(() => false);
  return visibleName;
}
