import type { Page } from 'patchright';

export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'url'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'file';

export interface FieldOption {
  value: string;
  label: string;
  selector: string;
}

export interface FormField {
  index: number;
  label: string;
  type: FieldType;
  name: string;
  id: string;
  required: boolean;
  options: FieldOption[];
  selector: string;
  currentValue: string;
}

export async function extractForm(page: Page): Promise<FormField[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.waitForSelector('form, #btn-submit, input[name="name"]', { timeout: 15000 });
      return await page.evaluate(EXTRACT_LEVER_FORM_SCRIPT);
    } catch (err) {
      lastError = err;
      await page.waitForTimeout(1000);
    }
  }
  throw lastError;
}

const EXTRACT_LEVER_FORM_SCRIPT = `(function() {
  function clean(s) {
    return (s || '')
      .replace(/\\(\\s*(required|optional)\\s*\\)/gi, '')
      .replace(/\\s+/g, ' ')
      .replace(/\\*/g, '')
      .replace(/✱/g, '')
      .trim();
  }

  function selectorFor(el) {
    if (el.id) return '#' + CSS.escape(el.id);
    var name = el.getAttribute('name');
    if (name) {
      var base = el.tagName.toLowerCase() + '[name="' + CSS.escape(name) + '"]';
      if (el.getAttribute('type') === 'radio') {
        return base + '[value="' + CSS.escape(el.value) + '"]';
      }
      return base;
    }
    var path = [];
    var node = el;
    while (node && node !== document.body) {
      var parent = node.parentElement;
      if (!parent) break;
      var idx = Array.prototype.indexOf.call(parent.children, node) + 1;
      path.unshift(node.tagName.toLowerCase() + ':nth-child(' + idx + ')');
      node = parent;
    }
    return path.join(' > ');
  }

  function isHidden(el) {
    if (el.getAttribute('type') === 'hidden') return true;
    if (el.getAttribute('aria-hidden') === 'true') return true;
    var style = window.getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';
  }

  var form = document.querySelector('#application-form, form') || document.body;
  var cards = Array.from(form.querySelectorAll('.application-question, li.application-question, .custom-question, .application-field'));
  var fields = [];
  var processedInputs = new Set();
  var processedRadioGroups = new Set();

  for (var i = 0; i < cards.length; i++) {
    var card = cards[i];
    var labelEl = card.querySelector('.application-label .text') || card.querySelector('.application-label') || card.querySelector('label');
    var rawText = labelEl ? labelEl.innerText : '';
    var labelText = clean(rawText);

    var isRequired = !!card.querySelector('.required') || /✱|\\*/.test(rawText);

    var inputs = Array.from(card.querySelectorAll('input, select, textarea'));
    if (inputs.length === 0) continue;

    // Check if this card is a radio group
    var radios = inputs.filter(function(i) { return i.type === 'radio'; });
    if (radios.length > 0) {
      var groupName = radios[0].name || selectorFor(radios[0]);
      if (processedRadioGroups.has(groupName)) continue;
      processedRadioGroups.add(groupName);

      for (var rIdx = 0; rIdx < radios.length; rIdx++) {
        processedInputs.add(radios[rIdx]);
      }

      var radioOptions = radios.map(function(r) {
        var optLabel = r.closest('label')?.querySelector('.application-answer-alternative')?.innerText ||
                       r.closest('label')?.innerText ||
                       r.value;
        return {
          value: r.value,
          label: clean(optLabel),
          selector: selectorFor(r)
        };
      });

      var checkedRadio = radios.find(function(r) { return r.checked; });
      var firstRadioRect = radios[0].getBoundingClientRect();
      fields.push({
        label: labelText || groupName,
        type: 'radio',
        name: groupName,
        id: '',
        required: isRequired || radios.some(function(r) { return r.required; }),
        options: radioOptions,
        selector: 'input[type="radio"][name="' + CSS.escape(groupName) + '"]',
        currentValue: checkedRadio ? checkedRadio.value : '',
        top: firstRadioRect.top + window.scrollY
      });
      continue;
    }

    // Process other inputs in the card
    for (var j = 0; j < inputs.length; j++) {
      var el = inputs[j];
      if (processedInputs.has(el)) continue;
      if (el.type === 'hidden' && el.name !== 'resume') continue;
      if (isHidden(el) && el.type !== 'file') continue;
      processedInputs.add(el);

      var tag = el.tagName.toLowerCase();
      var fieldType = 'text';
      if (tag === 'textarea') fieldType = 'textarea';
      else if (tag === 'select') fieldType = 'select';
      else if (el.type === 'file') fieldType = 'file';
      else if (el.type === 'email') fieldType = 'email';
      else if (el.type === 'tel') fieldType = 'tel';
      else if (el.type === 'url') fieldType = 'url';
      else if (el.type === 'checkbox') fieldType = 'checkbox';

      var fieldLabel = labelText;
      if (!fieldLabel) {
        fieldLabel = clean(el.placeholder || el.name || el.id);
      }

      var options = [];
      if (el instanceof HTMLSelectElement) {
        for (var k = 0; k < el.options.length; k++) {
          var opt = el.options[k];
          if (opt.disabled || (!opt.value && /select/i.test(opt.text))) continue;
          options.push({ value: opt.value, label: clean(opt.text), selector: '' });
        }
      }

      var rect = el.getBoundingClientRect();
      fields.push({
        label: fieldLabel,
        type: fieldType,
        name: el.name || '',
        id: el.id || '',
        required: isRequired || el.required || el.getAttribute('aria-required') === 'true',
        options: options,
        selector: selectorFor(el),
        currentValue: el.type === 'checkbox' ? String(el.checked) : (el.value || ''),
        top: rect.top + window.scrollY
      });
    }
  }

  // Also check for any standalone inputs outside cards (e.g. comments, standalone buttons/inputs)
  var standaloneInputs = Array.from(form.querySelectorAll('input, select, textarea'));
  for (var m = 0; m < standaloneInputs.length; m++) {
    var standalone = standaloneInputs[m];
    if (processedInputs.has(standalone)) continue;
    if (standalone.type === 'hidden' && standalone.name !== 'resume') continue;
    if (isHidden(standalone) && standalone.type !== 'file') continue;

    var sTag = standalone.tagName.toLowerCase();
    var sType = 'text';
    if (sTag === 'textarea') sType = 'textarea';
    else if (sTag === 'select') sType = 'select';
    else if (standalone.type === 'file') sType = 'file';
    else if (standalone.type === 'email') sType = 'email';
    else if (standalone.type === 'tel') sType = 'tel';
    else if (standalone.type === 'checkbox') sType = 'checkbox';

    var sLabel = clean(standalone.getAttribute('aria-label') || standalone.placeholder || standalone.name || standalone.id);
    var sOptions = [];
    if (standalone instanceof HTMLSelectElement) {
      for (var n = 0; n < standalone.options.length; n++) {
        var sOpt = standalone.options[n];
        if (sOpt.disabled || (!sOpt.value && /select/i.test(sOpt.text))) continue;
        sOptions.push({ value: sOpt.value, label: clean(sOpt.text), selector: '' });
      }
    }
    var sRect = standalone.getBoundingClientRect();
    fields.push({
      label: sLabel,
      type: sType,
      name: standalone.name || '',
      id: standalone.id || '',
      required: standalone.required || standalone.getAttribute('aria-required') === 'true',
      options: sOptions,
      selector: selectorFor(standalone),
      currentValue: standalone.type === 'checkbox' ? String(standalone.checked) : (standalone.value || ''),
      top: sRect.top + window.scrollY
    });
  }

  fields.sort(function(a, b) { return a.top - b.top; });
  return fields.map(function(f, index) { return Object.assign(Object.assign({}, f), { index: index }); });
})();
`;
