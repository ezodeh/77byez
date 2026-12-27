import { pick, setLang, getLang, onLangChange } from './language.js';

function anchorHref(page, isHome, hash) {
  return isHome ? `#${hash}` : `/#${hash}`;
}

export function renderHeader(mount, { site, page = 'home' } = {}) {
  const isHome = page === 'home';

  mount.innerHTML = `
    <header class="site-header glass" id="site-header">
      <div class="site-header__inner">
        <a href="/" class="site-header__brand" aria-label="${pick(site.brand.fullTitle)}">
          <img class="brand-mark" src="/logo/look26/loader-mark.png" alt="77" />
          <span class="brand-name">
            <strong data-brand-name>${pick(site.brand.name)}</strong>
            <small data-brand-tagline>${pick(site.brand.tagline)}</small>
          </span>
        </a>
        <nav class="site-header__nav" id="site-nav">
          <a href="/works" data-nav="works" data-i18n="nav.works"></a>
          <a href="${anchorHref(page, isHome, 'about')}" data-nav="about" data-i18n="nav.about"></a>
          <a href="${anchorHref(page, isHome, 'partners')}" data-nav="partners" data-i18n="nav.partners"></a>
          <a href="${anchorHref(page, isHome, 'contact')}" data-nav="contact" data-i18n="nav.contact"></a>
        </nav>
        <div class="site-header__actions">
          <button class="lang-toggle" id="lang-toggle" type="button" aria-label="Switch language / تبديل اللغة">
            <span class="lang-toggle__pill"></span>
            <span class="lang-toggle__opt" data-lang="ar">AR</span>
            <span class="lang-toggle__opt" data-lang="en">EN</span>
          </button>
          <button class="nav-burger" id="nav-burger" aria-label="Menu" aria-expanded="false" type="button">
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>
    </header>
  `;

  const header = mount.querySelector('#site-header');
  const nav = mount.querySelector('#site-nav');
  const burger = mount.querySelector('#nav-burger');
  const langToggle = mount.querySelector('#lang-toggle');

  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    burger.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
  });

  nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
    nav.classList.remove('is-open');
    burger.classList.remove('is-open');
  }));

  langToggle.addEventListener('click', () => {
    setLang(getLang() === 'ar' ? 'en' : 'ar');
  });

  onLangChange(() => {
    mount.querySelector('[data-brand-name]').textContent = pick(site.brand.name);
    mount.querySelector('[data-brand-tagline]').textContent = pick(site.brand.tagline);
  });

  window.addEventListener('scroll', () => {
    header.classList.toggle('is-scrolled', window.scrollY > 40);
  }, { passive: true });

  return header;
}
