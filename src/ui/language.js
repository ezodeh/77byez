import { strings } from '../data/strings.js';

const STORAGE_KEY = '77c-lang';
let currentLang = 'ar';

function resolve(dict, path) {
  return path.split('.').reduce((o, k) => (o ? o[k] : undefined), dict);
}

export function getLang() {
  return currentLang;
}

export function isRTL() {
  return currentLang === 'ar';
}

// Pick the right side of a { ar, en } bilingual object
export function pick(bilingual) {
  if (!bilingual) return '';
  return bilingual[currentLang] || bilingual.en || bilingual.ar || '';
}

// Translate a static UI-chrome key from data/strings.js, e.g. tr('nav.works')
export function tr(key) {
  const entry = resolve(strings, key);
  if (!entry) return key;
  return entry[currentLang] || entry.en || entry.ar || '';
}

// Scans a subtree for data-i18n* markers and fills them in. Call this again after
// injecting any new markup at runtime (popups, dynamic sections, admin panels) —
// it only runs automatically on initial load and on language change.
export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = tr(el.getAttribute('data-i18n'));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', tr(el.getAttribute('data-i18n-placeholder')));
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', tr(el.getAttribute('data-i18n-aria')));
  });
}

function applyDom() {
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  applyTranslations(document);
}

export function setLang(lang, { silent = false } = {}) {
  if (lang !== 'ar' && lang !== 'en') return;
  currentLang = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage unavailable */ }
  applyDom();
  if (!silent) window.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

export function toggleLang() {
  setLang(currentLang === 'ar' ? 'en' : 'ar');
}

// Must run before any page rendering so pick()/tr() are correct from the first paint
export function initLanguage() {
  let saved = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* storage unavailable */ }
  currentLang = saved === 'en' ? 'en' : 'ar';
  applyDom();
  return currentLang;
}

export function onLangChange(cb) {
  window.addEventListener('langchange', (e) => cb(e.detail.lang));
}
