import './styles/base.css';
import { initLanguage, pick, tr, applyTranslations, onLangChange } from './ui/language.js';
import { renderHeader } from './ui/header.js';
import { loadAll } from './data/loader.js';
import { initPopup, setGalleryApp } from './ui/popup.js';
import { renderHomeSections } from './ui/sections.js';
import { buildPanels } from './data/model.js';
import { initScrollReveal } from './ui/scrollReveal.js';
import { preloadLiquidAssets, shouldPreloadLiquidAssets } from './gallery/liquidAssetPreload.js';

initLanguage();

// Started before the site's own data fetch below, not after: the liquid logo's own
// ~6MB of shape/SDF assets used to not even begin downloading until after that fetch,
// the three.js bundle's dynamic import, and the gallery's synchronous scene setup had
// all already finished — three serial waits the logo's download had no real reason to
// sit behind. This needs nothing from site.json, only cheap, data-independent checks
// (shouldPreloadLiquidAssets) and the "well, WebGL exists at all" test already below,
// so it can race the data fetch instead of queuing politely after it.
if (hasWebGL() && shouldPreloadLiquidAssets()) preloadLiquidAssets().catch(() => {});

async function boot() {
  const data = await loadAll();

  renderHeader(document.getElementById('app-header'), { site: data.site, page: 'home' });
  renderHomeSections(document, data);
  initScrollReveal(document);
  initPopup(document.getElementById('popup-root'), data, buildPanels(data.works));
  scrollToHashWhenReady();

  const viewport = document.getElementById('gallery-viewport');
  const loading = document.getElementById('gallery-loading');
  const hint = document.getElementById('gallery-hint');
  const enterBtn = document.getElementById('enter-gallery-btn');
  const activateHint = document.getElementById('gallery-activate-hint');
  const exitHint = document.getElementById('gallery-exit-hint');
  const mobileExitBtn = document.getElementById('gallery-mobile-exit');
  const heroHintText = document.getElementById('hero-hint-text');

  let app = null;

  const enterBtnLabel = document.getElementById('enter-gallery-label');
  heroHintText.textContent = pick(data.site.hero.hint);
  enterBtnLabel.textContent = pick(data.site.hero.enterCta);

  // pick()/tr() are baked into innerHTML at render time, so every section that shows
  // translated copy needs to be re-rendered here — the header/3D-panel-titles/work
  // articles already do this (see header.js, scene.js, work-main.js); this page's home
  // sections and hero chrome didn't, which is why toggling language left them stuck in
  // the previous language.
  onLangChange(() => {
    renderHomeSections(document, data);
    initScrollReveal(document);
    heroHintText.textContent = pick(data.site.hero.hint);
    enterBtnLabel.textContent = pick(data.site.hero.enterCta);
    if (app) {
      document.getElementById('gallery-activate-hint-text').textContent = tr(app.isTouch ? 'gallery.tapHint' : 'gallery.activateHint');
      document.getElementById('gallery-exit-hint-text').textContent = tr('gallery.escHint');
    }
  });

  if (!hasWebGL()) {
    showNoWebglFallback(viewport);
    document.getElementById('page-loader').classList.add('hidden');
    return;
  }

  // Dynamic import: visitors who fail the WebGL check above never pay for three.js at all.
  const { GalleryApp } = await import('./gallery/scene.js');

  app = new GalleryApp(viewport, {
    performanceTier: data.site.performanceTier,
    logoAsset: data.site.logoAsset,
  });

  document.getElementById('gallery-activate-hint-text').textContent = tr(app.isTouch ? 'gallery.tapHint' : 'gallery.activateHint');
  exitHint.style.display = app.isTouch ? 'none' : '';
  document.getElementById('gallery-exit-hint-text').textContent = tr('gallery.escHint');
  mobileExitBtn.addEventListener('click', () => app.exitImmersive());

  app.onTargetChange = (panel) => {
    activateHint.classList.toggle('is-visible', !!panel);
  };
  app.onActivate = (panel, target) => {
    const originPoint = app.projectToScreen(target);
    window.dispatchEvent(new CustomEvent('open-panel-popup', { detail: { panel, originPoint } }));
  };
  app.onImmersiveEnter = () => {
    hint.classList.add('is-hidden');
    // Touch only — it's the only exit mechanism that makes sense there. Desktop used to
    // show this too (ESC alone wasn't discoverable enough), but pointer lock hides the
    // real cursor whenever it's actually engaged, so a floating button only a mouse can
    // reach was never reliably clickable in the first place: see the two proximity-
    // triggered doors in the gallery itself (doors.js) for how desktop exits instead.
    if (app.isTouch) mobileExitBtn.classList.add('is-visible');
    // Also hides the header (see header.css) — besides the clutter, its z-index (500,
    // needed to stay above normal scrolled content) sat above this exit button's.
    document.body.classList.add('has-immersive-gallery');
  };
  app.onImmersiveExit = () => {
    hint.classList.remove('is-hidden');
    mobileExitBtn.classList.remove('is-visible');
    document.body.classList.remove('has-immersive-gallery');
  };

  await app.populate(data);
  app.start();
  setGalleryApp(app);

  loading.classList.add('is-hidden');
  document.getElementById('page-loader').classList.add('hidden');

  enterBtn.addEventListener('click', () => app.enterImmersive());
  viewport.addEventListener('dblclick', () => {
    if (app.mode !== 'immersive') app.enterImmersive();
  });

  // Don't spend a render budget on the hero once the visitor has scrolled past it.
  const heroObserver = new IntersectionObserver(([entry]) => {
    if (app.mode !== 'immersive') app.suspended = !entry.isIntersecting;
  }, { threshold: 0 });
  heroObserver.observe(document.getElementById('hero'));

  window.__gallery = app; // dev convenience
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

function showNoWebglFallback(viewport) {
  viewport.innerHTML = `
    <div class="no-webgl-fallback">
      <img class="brand-mark" src="/logo/look26/loader-mark.png" alt="77" style="height:80px;" />
      <p style="max-width:420px;color:var(--ink-dim);" data-i18n="gallery.noWebgl"></p>
      <a href="/works" class="btn btn-primary" data-i18n="common.viewProject"></a>
    </div>
  `;
  applyTranslations(viewport);
}

function scrollToHashWhenReady() {
  if (!location.hash) return;
  requestAnimationFrame(() => {
    const el = document.querySelector(location.hash);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  });
}

boot();
