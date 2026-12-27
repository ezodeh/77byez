import { pick, tr, applyTranslations, onLangChange } from './language.js';
import { domainColor } from '../data/domainColors.js';
import { prevNextPanelInDomain } from '../data/model.js';
import { escapeHtml } from './format.js';
import { embedIframeUrl } from '../data/embeds.js';

const EMBED_LAYOUT_TYPES = new Set(['youtube', 'instagram', 'embed']);

// The panel builder's freeform embeds (youtube/instagram/embed panelLayout items) only
// ever show a static thumbnail on the 3D glass — this is where they actually become
// playable, as real iframes in the popup's media carousel.
function layoutEmbedSlides(work) {
  return (work.panelLayout || [])
    .filter((it) => EMBED_LAYOUT_TYPES.has(it.type))
    .map((it) => ({ type: 'video', src: it.src, iframeSrc: embedIframeUrl(it) }));
}

const state = {
  root: null,
  data: null,
  panels: [],
  galleryApp: null,
  activeWorkIndex: 0,
};

function isOpen() {
  return state.root && state.root.classList.contains('is-open');
}

function pauseGalleryIfNeeded() {
  const app = state.galleryApp;
  if (!app || app.mode !== 'immersive') return;
  // Touch visitors drive the gallery through mobileControls, not immersiveControls —
  // this used to always reach for immersiveControls.pause(), which is null on touch and
  // threw the moment a phone visitor opened a popup from inside the gallery.
  if (app.isTouch) app.mobileControls?.setEnabled(false);
  else app.immersiveControls?.pause();
}

function resumeGalleryIfNeeded() {
  const app = state.galleryApp;
  if (!app || app.mode !== 'immersive') return;
  if (app.isTouch) {
    app.mobileControls?.setEnabled(true);
  } else {
    app.immersiveControls?.resume();
    app.immersiveControls?.lock();
  }
}

function mediaHtml(work) {
  const media = [
    ...layoutEmbedSlides(work),
    ...((work.media && work.media.length) ? work.media
      : (work.cover && work.cover.src) ? [{ type: 'image', src: work.cover.src }] : []),
  ];

  if (!media.length) {
    const accent = domainColor(work.domain);
    return `
      <div class="popup-media popup-media--placeholder" style="--accent:${accent}">
        <span class="popup-media__mark">${escapeHtml(pick(work.title)).slice(0, 1)}</span>
        <span class="popup-media__title">${escapeHtml(pick(work.title))}</span>
      </div>`;
  }

  const slides = media.map((m, i) => {
    if (m.type === 'video') {
      const iframeSrc = m.iframeSrc || (/youtube|vimeo/.test(m.src) ? toEmbedUrl(m.src) : null);
      const body = iframeSrc
        ? `<iframe src="${iframeSrc}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
        : `<video src="${m.src}" controls playsinline></video>`;
      return `<div class="popup-slide" data-index="${i}">${body}</div>`;
    }
    return `<div class="popup-slide" data-index="${i}"><img src="${m.src}" alt="${escapeHtml(pick(work.title))}" loading="lazy" /></div>`;
  }).join('');

  const dots = media.length > 1
    ? `<div class="popup-media__dots">${media.map((_, i) => `<button class="popup-dot${i === 0 ? ' is-active' : ''}" data-goto="${i}"></button>`).join('')}</div>`
    : '';
  const arrows = media.length > 1
    ? `<button class="popup-media__arrow popup-media__arrow--prev" data-media-prev aria-label="prev">‹</button>
       <button class="popup-media__arrow popup-media__arrow--next" data-media-next aria-label="next">›</button>`
    : '';

  return `<div class="popup-media" data-carousel>${slides}${arrows}${dots}</div>`;
}

function toEmbedUrl(url) {
  const yt = url.match(/(?:youtu\.be\/|v=)([\w-]{6,})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return url;
}

function switcherHtml(panel, activeIndex) {
  if (panel.kind !== 'group' || panel.works.length < 2) return '';
  const chips = panel.works.map((w, i) => `
    <button class="popup-chip${i === activeIndex ? ' is-active' : ''}" data-switch="${i}">${escapeHtml(pick(w.title))}</button>
  `).join('');
  return `<div class="popup-switcher">${chips}</div>`;
}

function bodyHtml(panel, work) {
  const domainLabel = state.data.works.domains[work.domain] ? pick(state.data.works.domains[work.domain]) : work.domain;
  const role = pick(work.role);
  const description = pick(work.description);
  const tools = (work.tools || []).join(' · ');

  return `
    <div class="popup-eyebrow">${escapeHtml(domainLabel)} · ${work.year || ''}</div>
    <h2 class="popup-title">${escapeHtml(pick(work.title))}</h2>
    ${panel.kind === 'group' ? `<div class="popup-group-of">${escapeHtml(pick(panel.title))}</div>` : ''}
    ${role ? `<p class="popup-role">${escapeHtml(role)}</p>` : ''}
    ${description ? `<p class="popup-desc">${escapeHtml(description)}</p>` : ''}
    <dl class="popup-meta">
      ${tools ? `<div><dt>${tr('common.tools')}</dt><dd>${escapeHtml(tools)}</dd></div>` : ''}
      ${work.collaborators ? `<div><dt>${tr('common.collaborators')}</dt><dd>${escapeHtml(work.collaborators)}</dd></div>` : ''}
    </dl>
    <div class="popup-actions">
      ${work.link ? `<a class="btn hairline" href="${work.link}" target="_blank" rel="noopener">${tr('common.visitLink')}</a>` : ''}
      <a class="btn btn-primary" href="/work/${work.id}">${tr('common.readFull')}</a>
    </div>
  `;
}

function render(panel, workIndex = 0) {
  state.currentPanel = panel;
  state.activeWorkIndex = workIndex;
  const work = panel.works[workIndex];
  const { prev, next } = prevNextPanelInDomain(state.panels, panel);

  state.root.innerHTML = `
    <div class="popup-overlay" data-overlay>
      <div class="popup-panel glass" role="dialog" aria-modal="true">
        <button class="popup-close" data-close aria-label="${tr('common.close')}">&times;</button>
        <div class="popup-grid">
          ${mediaHtml(work)}
          <div class="popup-body">
            ${bodyHtml(panel, work)}
            ${switcherHtml(panel, workIndex)}
          </div>
        </div>
        <div class="popup-nav">
          <button class="popup-nav__btn" data-nav="prev" ${prev ? '' : 'disabled'}>‹ ${tr('common.prev')}</button>
          <button class="popup-nav__btn" data-nav="next" ${next ? '' : 'disabled'}>${tr('common.next')} ›</button>
        </div>
      </div>
    </div>
  `;
  applyTranslations(state.root);
  wireEvents(panel, prev, next);

  // Only the initial open (from a 3D-scene activation) grows from the clicked panel's
  // screen position — internal prev/next/switcher navigation reuses the same open popup,
  // so it should scale from its own center like a normal panel change, not re-anchor.
  const panelEl = state.root.querySelector('.popup-panel');
  if (state.originPoint) {
    panelEl.style.transformOrigin = `${state.originPoint.x}px ${state.originPoint.y}px`;
    state.originPoint = null;
  } else {
    panelEl.style.transformOrigin = '';
  }

  state.root.classList.add('is-open');
  document.body.classList.add('no-scroll');
}

function wireEvents(panel, prevPanel, nextPanel) {
  const overlay = state.root.querySelector('[data-overlay]');
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  state.root.querySelector('[data-close]').addEventListener('click', close);

  state.root.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', () => render(panel, Number(btn.dataset.switch)));
  });

  const prevBtn = state.root.querySelector('[data-nav="prev"]');
  const nextBtn = state.root.querySelector('[data-nav="next"]');
  if (prevPanel) prevBtn.addEventListener('click', () => render(prevPanel, 0));
  if (nextPanel) nextBtn.addEventListener('click', () => render(nextPanel, 0));

  const carousel = state.root.querySelector('[data-carousel]');
  if (carousel) wireCarousel(carousel);
}

function wireCarousel(carousel) {
  const slides = [...carousel.querySelectorAll('.popup-slide')];
  const dots = [...carousel.querySelectorAll('.popup-dot')];
  let idx = 0;
  const goto = (i) => {
    idx = (i + slides.length) % slides.length;
    slides.forEach((s, si) => s.classList.toggle('is-active', si === idx));
    dots.forEach((d, di) => d.classList.toggle('is-active', di === idx));
  };
  slides.forEach((s, i) => s.classList.toggle('is-active', i === 0));
  carousel.querySelector('[data-media-prev]')?.addEventListener('click', () => goto(idx - 1));
  carousel.querySelector('[data-media-next]')?.addEventListener('click', () => goto(idx + 1));
  dots.forEach((d) => d.addEventListener('click', () => goto(Number(d.dataset.goto))));
}

function openFliphtml(url) {
  state.root.innerHTML = `
    <div class="popup-overlay" data-overlay>
      <div class="popup-panel popup-panel--flip glass">
        <button class="popup-close" data-close aria-label="${tr('common.close')}">&times;</button>
        <iframe class="popup-flip-frame" src="${url}" loading="lazy" allowfullscreen></iframe>
      </div>
    </div>
  `;
  const overlay = state.root.querySelector('[data-overlay]');
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  state.root.querySelector('[data-close]').addEventListener('click', close);
  state.root.classList.add('is-open');
  document.body.classList.add('no-scroll');
  pauseGalleryIfNeeded();
}

function findPanelForWorkId(id) {
  return state.panels.find((p) => p.works.some((w) => w.id === id));
}

export function openPanel(panel, workId, originPoint) {
  if (panel.lectern === 'fliphtml' && panel.fliphtml_url) {
    openFliphtml(panel.fliphtml_url);
    return;
  }
  const startIndex = workId ? Math.max(0, panel.works.findIndex((w) => w.id === workId)) : 0;
  state.originPoint = originPoint || null;
  pauseGalleryIfNeeded();
  render(panel, startIndex);
}

export function openWorkById(id) {
  const panel = findPanelForWorkId(id);
  if (panel) openPanel(panel, id);
}

export function close() {
  if (!isOpen()) return;
  state.root.classList.remove('is-open');
  state.root.innerHTML = '';
  document.body.classList.remove('no-scroll');
  resumeGalleryIfNeeded();
}

export function initPopup(root, data, panels, { galleryApp = null } = {}) {
  state.root = root;
  state.data = data;
  state.panels = panels;
  state.galleryApp = galleryApp;

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) close();
  });
  window.addEventListener('open-panel-popup', (e) => openPanel(e.detail.panel, e.detail.workId, e.detail.originPoint));
  onLangChange(() => {
    if (isOpen() && state.currentPanel) render(state.currentPanel, state.activeWorkIndex);
  });
}

// The gallery (if any) may finish initializing after the popup does — attach it once ready
// so opening a popup mid-immersive-session can pause/resume pointer lock correctly.
export function setGalleryApp(app) {
  state.galleryApp = app;
}
