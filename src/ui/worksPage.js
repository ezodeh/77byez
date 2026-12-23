import { pick, tr, applyTranslations, onLangChange } from './language.js';
import { sortByYearDesc, sortByYearAsc } from '../data/model.js';
import { escapeHtml } from './format.js';
import { workCardHtml, wireWorkCards } from './workCard.js';
import { initScrollReveal } from './scrollReveal.js';

const state = {
  works: [],
  domains: {},
  site: null,
  activeDomain: 'all',
  sort: 'desc',
};

function applyFilterSort() {
  let list = state.activeDomain === 'all'
    ? state.works
    : state.works.filter((w) => w.domain === state.activeDomain);
  list = state.sort === 'desc' ? sortByYearDesc(list) : sortByYearAsc(list);
  return list;
}

function renderGrid(root) {
  const grid = root.querySelector('#works-grid');
  const list = applyFilterSort();
  grid.innerHTML = list.length
    ? list.map((w, i) => workCardHtml(w, state.domains, i)).join('')
    : `<p class="works-empty">${escapeHtml(tr('worksPage.empty'))}</p>`;
  wireWorkCards(grid);
  initScrollReveal(grid);
}

function renderChips(root) {
  const chips = root.querySelector('#domain-chips');
  const domainEntries = Object.entries(state.domains);
  chips.innerHTML = `
    <button class="chip${state.activeDomain === 'all' ? ' active' : ''}" data-domain="all">${escapeHtml(pick(state.site.worksPage.filterAll))}</button>
    ${domainEntries.map(([id, label]) => `
      <button class="chip${state.activeDomain === id ? ' active' : ''}" data-domain="${id}">${escapeHtml(pick(label))}</button>
    `).join('')}
  `;
  chips.querySelectorAll('[data-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeDomain = btn.dataset.domain;
      renderChips(root);
      renderGrid(root);
    });
  });
}

function sortLabel() {
  return pick(state.sort === 'desc' ? state.site.worksPage.sortNewest : state.site.worksPage.sortOldest);
}

function wireSort(root) {
  const sortBtn = root.querySelector('#sort-toggle');
  sortBtn.textContent = sortLabel();
  sortBtn.addEventListener('click', () => {
    state.sort = state.sort === 'desc' ? 'asc' : 'desc';
    sortBtn.textContent = sortLabel();
    renderGrid(root);
  });
}

export function renderWorksPage(root, data) {
  state.works = data.works.works;
  state.domains = data.works.domains;
  state.site = data.site;

  root.querySelector('#works-page-title').textContent = pick(data.site.worksPage.title);

  root.querySelector('#works-toolbar').innerHTML = `
    <div class="domain-chips" id="domain-chips"></div>
    <button class="chip sort-toggle" id="sort-toggle"></button>
  `;

  renderChips(root);
  wireSort(root);
  renderGrid(root);
  applyTranslations(root);

  // Chips/grid rebuild their innerHTML (and rewire their own listeners) from scratch on
  // every call, so re-invoking them here is safe; the sort button is a single persistent
  // node, so only its label is refreshed — re-running wireSort would stack a second click
  // listener on it.
  onLangChange(() => {
    root.querySelector('#works-page-title').textContent = pick(state.site.worksPage.title);
    renderChips(root);
    root.querySelector('#sort-toggle').textContent = sortLabel();
    renderGrid(root);
    applyTranslations(root);
  });
}
