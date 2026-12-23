import { pick } from './language.js';
import { domainColor } from '../data/domainColors.js';
import { escapeHtml } from './format.js';
import { openWorkById } from './popup.js';

export function workCardHtml(work, domains, index = 0) {
  const domainLabel = domains[work.domain] ? pick(domains[work.domain]) : work.domain;
  const accent = domainColor(work.domain);
  const cover = work.cover && work.cover.src;
  return `
    <a class="work-card hairline reveal-item" href="/work/${work.id}" data-work-id="${work.id}" style="--accent:${accent};--reveal-index:${index % 8}">
      <div class="work-card__media">
        ${cover ? `<img src="${cover}" alt="" loading="lazy" />` : `<span class="work-card__mark">${escapeHtml(pick(work.title)).charAt(0) || '·'}</span>`}
      </div>
      <div class="work-card__meta">
        <span class="work-card__domain">${escapeHtml(domainLabel)}</span>
        <h3 class="work-card__title">${escapeHtml(pick(work.title))}</h3>
        <span class="work-card__year">${work.year || ''}</span>
      </div>
    </a>
  `;
}

export function wireWorkCards(container) {
  container.querySelectorAll('[data-work-id]').forEach((card) => {
    card.addEventListener('click', (e) => {
      e.preventDefault();
      openWorkById(card.dataset.workId);
    });
  });
}
