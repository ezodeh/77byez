import { state, saveFile } from '../state.js';
import { showToast } from '../toast.js';
import { escapeHtml } from '../../ui/format.js';

let selectedId = null;

function workOptions() {
  return state.works.works
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((w) => `<option value="${w.id}" ${w.id === selectedId ? 'selected' : ''}>${w.id} — ${escapeHtml(w.title.en || w.title.ar)}</option>`)
    .join('');
}

function toolbarHtml(prefix) {
  return `
    <div class="richtext-toolbar">
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="bold" data-target="${prefix}"><b>B</b></button>
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="italic" data-target="${prefix}"><i>I</i></button>
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="insertUnorderedList" data-target="${prefix}">• List</button>
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="createLink" data-target="${prefix}">Link</button>
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="insertImage" data-target="${prefix}">Image URL</button>
      <button type="button" class="admin-btn admin-btn-sm" data-cmd="removeFormat" data-target="${prefix}">Clear</button>
    </div>
  `;
}

function wireToolbar(panel) {
  panel.querySelectorAll('[data-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const editor = panel.querySelector(`#editor-${btn.dataset.target}`);
      editor.focus();
      if (btn.dataset.cmd === 'createLink' || btn.dataset.cmd === 'insertImage') {
        const url = window.prompt(btn.dataset.cmd === 'createLink' ? 'Link URL:' : 'Image URL:'); // eslint-disable-line no-alert
        if (url) document.execCommand(btn.dataset.cmd, false, url);
      } else {
        document.execCommand(btn.dataset.cmd, false, null);
      }
      updatePreview(panel, btn.dataset.target);
    });
  });
}

function updatePreview(panel, lang) {
  const editor = panel.querySelector(`#editor-${lang}`);
  const preview = panel.querySelector(`#preview-${lang}`);
  preview.innerHTML = editor.innerHTML;
}

function renderArticleFor(container, workId) {
  selectedId = workId;
  const work = state.works.works.find((w) => w.id === workId);
  const panel = container.querySelector('#article-panel');
  if (!work) { panel.innerHTML = ''; return; }
  work.article = work.article || { ar: '', en: '' };

  panel.innerHTML = `
    <div class="admin-card">
      <h3>Arabic</h3>
      ${toolbarHtml('ar')}
      <div class="richtext-editor" id="editor-ar" contenteditable="true" dir="rtl">${work.article.ar || ''}</div>
      <p style="color:var(--ink-faint);font-size:.78rem;margin-top:10px;">Live preview</p>
      <div class="richtext-preview" id="preview-ar" dir="rtl">${work.article.ar || ''}</div>
    </div>
    <div class="admin-card">
      <h3>English</h3>
      ${toolbarHtml('en')}
      <div class="richtext-editor" id="editor-en" contenteditable="true" dir="ltr">${work.article.en || ''}</div>
      <p style="color:var(--ink-faint);font-size:.78rem;margin-top:10px;">Live preview</p>
      <div class="richtext-preview" id="preview-en" dir="ltr">${work.article.en || ''}</div>
    </div>
    <button class="admin-btn admin-btn-primary" id="save-article-btn">Save article</button>
  `;

  wireToolbar(panel);
  ['ar', 'en'].forEach((lang) => {
    panel.querySelector(`#editor-${lang}`).addEventListener('input', () => updatePreview(panel, lang));
  });

  panel.querySelector('#save-article-btn').addEventListener('click', async () => {
    work.article = {
      ar: panel.querySelector('#editor-ar').innerHTML,
      en: panel.querySelector('#editor-en').innerHTML,
    };
    try {
      await saveFile('works');
      showToast('Article saved');
    } catch (err) {
      showToast(`Save failed: ${err.message}`, { error: true });
    }
  });
}

export function renderArticlesScreen(container) {
  if (!selectedId && state.works.works.length) selectedId = state.works.works[0].id;

  container.innerHTML = `
    <div class="admin-header"><h1>Article Editor</h1></div>
    <div class="admin-card">
      <div class="admin-field"><label>Choose a work</label><select class="admin-select" id="work-picker">${workOptions()}</select></div>
    </div>
    <div id="article-panel"></div>
  `;

  container.querySelector('#work-picker').addEventListener('change', (e) => renderArticleFor(container, e.target.value));
  renderArticleFor(container, selectedId);
}
