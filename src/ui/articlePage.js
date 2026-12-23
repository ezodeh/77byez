import { pick, tr, applyTranslations } from './language.js';
import { getWork, prevNextInDomain } from '../data/model.js';
import { domainColor } from '../data/domainColors.js';
import { escapeHtml } from './format.js';

function heroHtml(work) {
  const cover = work.cover && work.cover.src;
  const firstMedia = work.media && work.media[0];
  const src = cover || (firstMedia && firstMedia.src);
  const accent = domainColor(work.domain);
  if (!src) {
    return `<div class="article-hero article-hero--placeholder" style="--accent:${accent}">
      <span>${escapeHtml(pick(work.title))}</span>
    </div>`;
  }
  if (!cover && firstMedia && firstMedia.type === 'video') {
    return `<div class="article-hero"><video src="${src}" controls playsinline></video></div>`;
  }
  return `<div class="article-hero"><img src="${src}" alt="${escapeHtml(pick(work.title))}" /></div>`;
}

function galleryHtml(work) {
  const media = work.media || [];
  const rest = work.cover && work.cover.src ? media : media.slice(1);
  if (!rest.length) return '';
  return `<div class="article-gallery">
    ${rest.map((m) => (m.type === 'video'
    ? `<div class="article-gallery__item"><video src="${m.src}" controls playsinline></video></div>`
    : `<div class="article-gallery__item"><img src="${m.src}" loading="lazy" alt="" /></div>`)).join('')}
  </div>`;
}

// work.article is owner-authored rich text/HTML from the password-gated admin (trusted);
// the plain-text description from works.json is the fallback and gets escaped.
function bodyHtml(work) {
  const rich = pick(work.article);
  if (rich) return `<div class="article-richtext">${rich}</div>`;
  const desc = pick(work.description);
  return desc ? `<div class="article-richtext"><p>${escapeHtml(desc)}</p></div>` : '';
}

export function renderArticle(root, data, workId) {
  const work = getWork(data.works.works, workId);

  if (!work) {
    root.innerHTML = `
      <div class="container article-notfound">
        <p data-i18n="worksPage.empty"></p>
        <a href="/works" class="btn btn-primary" data-i18n="common.backToWorks"></a>
      </div>`;
    applyTranslations(root);
    return null;
  }

  const domainLabel = data.works.domains[work.domain] ? pick(data.works.domains[work.domain]) : work.domain;
  const { prev, next } = prevNextInDomain(data.works.works, work);

  root.innerHTML = `
    <article class="article">
      ${heroHtml(work)}
      <div class="container article-container">
        <div class="article-meta">
          <span class="eyebrow">${escapeHtml(domainLabel)} · ${work.year || ''}</span>
          <h1>${escapeHtml(pick(work.title))}</h1>
          ${pick(work.role) ? `<p class="article-role">${escapeHtml(pick(work.role))}</p>` : ''}
        </div>
        ${bodyHtml(work)}
        ${galleryHtml(work)}
        <dl class="article-facts">
          ${(work.tools && work.tools.length) ? `<div><dt>${tr('common.tools')}</dt><dd>${escapeHtml(work.tools.join(' · '))}</dd></div>` : ''}
          ${work.collaborators ? `<div><dt>${tr('common.collaborators')}</dt><dd>${escapeHtml(work.collaborators)}</dd></div>` : ''}
        </dl>
        <div class="article-actions">
          ${work.link ? `<a class="btn hairline" href="${work.link}" target="_blank" rel="noopener">${tr('common.visitLink')}</a>` : ''}
          <a class="btn" href="/works">${tr('common.backToWorks')}</a>
        </div>
        <nav class="article-nav">
          ${prev ? `<a href="/work/${prev.id}" class="article-nav__link article-nav__link--prev"><span>‹ ${tr('common.prev')}</span><strong>${escapeHtml(pick(prev.title))}</strong></a>` : '<span></span>'}
          ${next ? `<a href="/work/${next.id}" class="article-nav__link article-nav__link--next"><span>${tr('common.next')} ›</span><strong>${escapeHtml(pick(next.title))}</strong></a>` : '<span></span>'}
        </nav>
      </div>
    </article>
  `;
  applyTranslations(root);
  return work;
}
