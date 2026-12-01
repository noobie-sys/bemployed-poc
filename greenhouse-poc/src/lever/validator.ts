import type { Page } from 'patchright';
import type { FormField } from './formExtractor';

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
        const hasFiles = (el as HTMLInputElement).files?.length ?? 0 > 0;
        const success = !!document.querySelector('.resume-upload-success, .file-name');
        value = hasFiles || success ? 'file-selected' : '';
      } else {
        value = (el as HTMLInputElement).value ?? '';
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
        if (option && state.value !== option.value && !state.value.toLowerCase().includes(expected.toLowerCase())) {
          valueMismatches.push(`${field.label}: expected "${expected}", found "${state.value}"`);
        }
      } else if (field.type === 'tel' || /phone/i.test(field.label || field.name)) {
        const digitsActual = state.value.replace(/\D/g, '');
        const digitsExpected = expected.replace(/\D/g, '');
        if (digitsActual !== digitsExpected && !digitsActual.endsWith(digitsExpected) && !digitsExpected.endsWith(digitsActual)) {
          valueMismatches.push(`${field.label}: expected "${expected}", found "${state.value}"`);
        }
      } else if (field.type !== 'file' && field.type !== 'checkbox' && state.value !== expected) {
        if (!state.value.toLowerCase().includes(expected.toLowerCase()) && !expected.toLowerCase().includes(state.value.toLowerCase())) {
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
      if (text && text.length < 200 && !/select|loading/i.test(text)) texts.push(text);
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
      if (!el) return false;
      if ('files' in el && el.files && el.files.length > 0) return true;
      return false;
    },
    field.selector,
  ).catch(() => false);

  if (fileExists) return true;

  const successBadge = await page.locator('.resume-upload-success, .file-name').first().isVisible().catch(() => false);
  if (successBadge) return true;

  const visibleName = await page.getByText(fileName, { exact: false }).first().isVisible().catch(() => false);
  return visibleName;
}
