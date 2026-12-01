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
      await page.waitForSelector('input, select, textarea', { timeout: 15000 });
      return await page.evaluate(EXTRACT_FORM_SCRIPT);
    } catch (err) {
      lastError = err;
      await page.waitForTimeout(1000);
    }
  }
  throw lastError;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EXTRACT_FORM_SCRIPT = `(function() {
  function clean(s) {
    return s.replace(/\\(\\s*(required|optional)\\s*\\)/gi, '').replace(/\\s+/g, ' ').replace(/\\*/g, '').trim();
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
  function labelFor(el) {
    var ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel) {
      return { text: clean(ariaLabel), requiredHint: el.getAttribute('aria-required') === 'true', optionalHint: false };
    }
    var labelledby = el.getAttribute('aria-labelledby');
    if (labelledby) {
      var text = labelledby.split(/\\s+/).map(function(id) { var el = document.getElementById(id); return el ? el.textContent : ''; }).join(' ');
      if (text.trim()) {
        return { text: clean(text), requiredHint: /\\*|\\(required\\)/i.test(text), optionalHint: /\\(optional\\)/i.test(text) };
      }
    }
    if (el.id) {
      var l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (l) {
        var raw = l.textContent ?? '';
        return { text: clean(raw), requiredHint: /\\*|\\(required\\)/i.test(raw), optionalHint: /\\(optional\\)/i.test(raw) };
      }
    }
    var wrapping = el.closest('label');
    if (wrapping) {
      var raw = wrapping.textContent ?? '';
      return { text: clean(raw), requiredHint: /\\*|\\(required\\)/i.test(raw), optionalHint: /\\(optional\\)/i.test(raw) };
    }
    var node = el.parentElement;
    for (var depth = 0; node && depth < 4; depth++, node = node.parentElement) {
      var siblings = node.querySelectorAll('input, select, textarea');
      if (siblings.length > 1) continue;
      var labelEl = node.querySelector('label, legend, [class*="label" i]');
      if (labelEl) {
        var raw = labelEl.textContent ?? '';
        if (raw.trim()) {
          return { text: clean(raw), requiredHint: /\\*|\\(required\\)/i.test(raw), optionalHint: /\\(optional\\)/i.test(raw) };
        }
      }
    }
    var fallback = el.getAttribute('placeholder') ?? el.getAttribute('name') ?? el.id ?? '';
    return { text: clean(fallback), requiredHint: false, optionalHint: false };
  }
  function typeOf(el) {
    var tag = el.tagName.toLowerCase();
    if (tag === 'textarea') return 'textarea';
    if (tag === 'select') return 'select';
    if (tag !== 'input') return null;
    var t = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (t === 'email') return 'email';
    if (t === 'tel') return 'tel';
    if (t === 'url') return 'url';
    if (t === 'file') return 'file';
    if (t === 'radio') return 'radio';
    if (t === 'checkbox') return 'checkbox';
    if (t === 'text' || t === 'number' || t === 'search' || t === 'password') return 'text';
    return null;
  }
  function isHidden(el) {
    if (el.getAttribute('type') === 'hidden') return true;
    if (el.getAttribute('aria-hidden') === 'true') return true;
    var style = window.getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';
  }
  var root = document.querySelector('form') ?? document.querySelector('main') ?? document.body;
  if (!root) return [];
  var fields = [];
  var elements = Array.from(root.querySelectorAll('input, select, textarea'));
  var radioGroups = new Map();
  for (var i = 0; i < elements.length; i++) {
    var el = elements[i];
    if (el instanceof HTMLInputElement && el.type === 'radio' && !isHidden(el)) {
      var key = el.name || selectorFor(el);
      var group = radioGroups.get(key);
      if (!group) { group = []; radioGroups.set(key, group); }
      group.push(el);
    }
  }
  for (var i = 0; i < elements.length; i++) {
    var el = elements[i];
    var fieldType = typeOf(el);
    if (!fieldType) continue;
    if (fieldType === 'radio') continue;
    if (isHidden(el) && fieldType !== 'file') continue;
    if (el instanceof HTMLButtonElement) continue;
    var _label = labelFor(el);
    var text = _label.text, requiredHint = _label.requiredHint, optionalHint = _label.optionalHint;
    var required = (el.required || el.getAttribute('aria-required') === 'true' || requiredHint);
    var options = [];
    if (el instanceof HTMLSelectElement) {
      for (var j = 0; j < el.options.length; j++) {
        var opt = el.options[j];
        if (opt.disabled || (!opt.value && /select|choose/i.test(opt.textContent ?? ''))) continue;
        options.push({ value: opt.value, label: clean(opt.textContent ?? ''), selector: '' });
      }
    }
    var id = el.id ?? '';
    if (id.startsWith('iti-')) continue;
    var rect = el.getBoundingClientRect();
    var topPos = rect.top + window.scrollY;
    fields.push({
      label: text,
      type: fieldType,
      name: el.getAttribute('name') ?? '',
      id: id,
      required: required && !optionalHint,
      options: options,
      selector: selectorFor(el),
      currentValue: el instanceof HTMLInputElement && el.type === 'checkbox' ? String(el.checked) : (el.value ?? ''),
      top: topPos,
    });
  }
  var _entries = Array.from(radioGroups.entries());
  for (var i = 0; i < _entries.length; i++) {
    var _group = _entries[i];
    var groupKey = _group[0];
    var radios = _group[1];
    var first = radios[0];
    var firstRect = first.getBoundingClientRect();
    var radioTop = firstRect.top + window.scrollY;
    var groupLabel = '';
    var requiredHint = false;
    var optionalHint = false;
    var fieldset = first.closest('fieldset');
    var legend = fieldset?.querySelector('legend');
    if (legend?.textContent?.trim()) {
      groupLabel = clean(legend.textContent);
      requiredHint = /\\*|\\(required\\)/i.test(legend.textContent);
      optionalHint = /\\(optional\\)/i.test(legend.textContent);
    }
    if (!groupLabel) {
      var _label2 = labelFor(first);
      groupLabel = _label2.text;
      requiredHint = _label2.requiredHint;
      optionalHint = _label2.optionalHint;
    }
    var options = radios.map(function(radio) {
      var optLabel = radio.value;
      if (radio.id) {
        var l = document.querySelector('label[for="' + CSS.escape(radio.id) + '"]');
        if (l?.textContent?.trim()) optLabel = clean(l.textContent);
      } else {
        var wrapping = radio.closest('label');
        if (wrapping?.textContent?.trim()) optLabel = clean(wrapping.textContent);
      }
      return { value: radio.value, label: optLabel, selector: selectorFor(radio) };
    });
    var checked = radios.find(function(r) { return r.checked; });
    fields.push({
      label: groupLabel,
      type: 'radio',
      name: groupKey,
      id: '',
      required: (radios.some(function(r) { return r.required; }) || requiredHint) && !optionalHint,
      options: options,
      selector: 'input[type="radio"][name="' + CSS.escape(groupKey) + '"]',
      currentValue: checked?.value ?? '',
      top: radioTop,
    });
  }
  fields.sort(function(a, b) { return a.top - b.top; });
  return fields.map(function(f, index) { return Object.assign(Object.assign({}, f), { index: index }); });
})();
`;
