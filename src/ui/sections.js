import { pick, tr, applyTranslations, isRTL } from './language.js';
import { featuredWorks } from '../data/model.js';
import { escapeHtml } from './format.js';
import { workCardHtml, wireWorkCards } from './workCard.js';
import { roleIconSvg, socialIconSvg } from './icons.js';
import { DOMAIN_COLORS } from '../data/domainColors.js';

const ROLE_ACCENT_COLORS = Object.values(DOMAIN_COLORS);

// Shared by About/Contact/Footer so the same admin-managed platform list renders the
// same icon everywhere rather than three different treatments of one data source.
function socialLinksHtml(socials) {
  return (socials || []).map((s) => `
    <a class="social-icon" href="${s.url}" target="_blank" rel="noopener" aria-label="${escapeHtml(s.platform)}" title="${escapeHtml(s.platform)}">
      ${socialIconSvg(s.platform)}
    </a>
  `).join('');
}

export function renderAbout(container, site) {
  const about = site.about;
  const socials = site.contact?.socials;
  container.innerHTML = `
    <span class="eyebrow">${escapeHtml(pick(about.title))}</span>
    <div class="about-grid">
      <div class="about-copy">
        <p class="about-intro">${escapeHtml(pick(about.intro))}</p>
        <p class="about-journey">${escapeHtml(pick(about.journey))}</p>
      </div>
      <div class="about-roles">
        <span class="about-roles__title">${escapeHtml(pick(about.rolesTitle))}</span>
        <ul class="role-list">
          ${about.roles.map((r, i) => `
            <li>
              <span class="role-icon" style="--role-accent:${ROLE_ACCENT_COLORS[i % ROLE_ACCENT_COLORS.length]}">${roleIconSvg(i)}</span>
              <span>${escapeHtml(pick(r))}</span>
            </li>
          `).join('')}
        </ul>
        ${socials?.length ? `<div class="about-socials">${socialLinksHtml(socials)}</div>` : ''}
      </div>
    </div>
  `;
}

function moreWorksCardHtml(label, index) {
  return `
    <a class="work-card work-card--more hairline reveal-item" href="/works" style="--reveal-index:${index % 8}">
      <div class="work-card__media work-card__media--more">
        <span class="work-card__more-arrow" aria-hidden="true">&#8594;</span>
      </div>
      <div class="work-card__meta">
        <h3 class="work-card__title">${escapeHtml(label)}</h3>
      </div>
    </a>
  `;
}

export function renderSelectedWorks(container, data) {
  const { site, works } = data;
  const featured = featuredWorks(works.works).slice(0, 7);

  container.innerHTML = `
    <div class="section-head">
      <span class="eyebrow">${escapeHtml(pick(site.selectedWorks.subtitle))}</span>
      <h2>${escapeHtml(pick(site.selectedWorks.title))}</h2>
    </div>
    <div class="work-grid">
      ${featured.map((w, i) => workCardHtml(w, works.domains, i % 8)).join('')}
      ${moreWorksCardHtml(pick(site.selectedWorks.allWorksCta), featured.length)}
    </div>
  `;
  wireWorkCards(container);
}

export function renderPartners(container, data) {
  const { site, partners } = data;
  const list = [...partners.partners].sort((a, b) => (a.order || 0) - (b.order || 0));
  container.innerHTML = `
    <div class="section-head">
      <span class="eyebrow">${escapeHtml(pick(site.partners.subtitle))}</span>
      <h2>${escapeHtml(pick(site.partners.title))}</h2>
    </div>
    <div class="partner-wall">
      ${list.map((p, i) => {
        const isIndividual = p.type === 'individual';
        const tag = isIndividual && p.link ? 'a' : 'div';
        const href = isIndividual && p.link ? `href="${p.link}" target="_blank" rel="noopener"` : '';
        const cls = `partner-tile hairline reveal-item${isIndividual ? ' partner-tile--individual' : ''}`;
        const inner = isIndividual
          ? `<span>${escapeHtml(pick(p.name))}</span>`
          : (p.logo ? `<img src="${p.logo}" alt="${escapeHtml(pick(p.name))}" loading="lazy" />` : `<span>${escapeHtml(pick(p.name))}</span>`);
        return `<${tag} class="${cls}" style="--reveal-index:${i % 8}" ${href}>${inner}</${tag}>`;
      }).join('')}
    </div>
  `;
}

export function renderContact(container, site) {
  const c = site.contact;
  const socialsHtml = socialLinksHtml(c.socials);

  container.innerHTML = `
    <div class="section-head">
      <h2>${escapeHtml(pick(c.title))}</h2>
      <p>${escapeHtml(pick(c.intro))}</p>
    </div>
    <div class="contact-grid">
      <form class="contact-form glass" id="contact-form">
        <input type="text" name="company" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <label>
          <span>${escapeHtml(pick(c.formName))}</span>
          <input type="text" name="name" required />
        </label>
        <label>
          <span>${escapeHtml(pick(c.formEmail))}</span>
          <input type="email" name="email" required />
        </label>
        <label>
          <span>${escapeHtml(pick(c.formMessage))}</span>
          <textarea name="message" rows="4" required></textarea>
        </label>
        <button type="submit" class="btn btn-primary">${escapeHtml(pick(c.formSubmit))}</button>
        <p class="contact-form__status" data-status></p>
      </form>
      <div class="contact-direct">
        ${c.email ? `<a class="contact-email btn btn-primary" href="mailto:${c.email}">${escapeHtml(c.email)}</a>` : ''}
        ${c.newsletter ? `
          <div class="newsletter glass">
            <h3>${escapeHtml(pick(c.newsletter.title))}</h3>
            <p>${escapeHtml(pick(c.newsletter.description))}</p>
            <form class="newsletter-form" id="newsletter-form">
              <input type="text" name="company" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true" />
              <input type="email" name="email" placeholder="${escapeHtml(pick(c.newsletter.placeholder))}" required />
              <button type="submit" class="btn hairline">${escapeHtml(pick(c.newsletter.submitLabel))}</button>
            </form>
            <p class="newsletter-form__status" data-newsletter-status></p>
            ${socialsHtml ? `<div class="contact-socials">${socialsHtml}</div>` : ''}
          </div>
        ` : (socialsHtml ? `<div class="contact-socials">${socialsHtml}</div>` : '')}
      </div>
    </div>
  `;

  wireContactForm(container, c);
  if (c.newsletter) wireNewsletterForm(container, c.newsletter);
}

function wireContactForm(container, copy) {
  const form = container.querySelector('#contact-form');
  const status = container.querySelector('[data-status]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get('company')) return; // honeypot tripped, silently drop

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    status.textContent = tr('contactForm.sending');
    status.className = 'contact-form__status is-pending';

    try {
      const res = await fetch('/api/contact.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fd.get('name'),
          email: fd.get('email'),
          message: fd.get('message'),
        }),
      });
      if (!res.ok) throw new Error('bad status');
      status.textContent = pick(copy.formSuccess);
      status.className = 'contact-form__status is-success';
      form.reset();
    } catch {
      status.textContent = pick(copy.formError);
      status.className = 'contact-form__status is-error';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function wireNewsletterForm(container, copy) {
  const form = container.querySelector('#newsletter-form');
  const status = container.querySelector('[data-newsletter-status]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get('company')) return; // honeypot tripped, silently drop

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    status.textContent = '';
    status.className = 'newsletter-form__status';

    try {
      const res = await fetch('/api/newsletter.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: fd.get('email') }),
      });
      if (!res.ok) throw new Error('bad status');
      status.textContent = pick(copy.successMessage);
      status.className = 'newsletter-form__status is-success';
      form.reset();
    } catch {
      status.textContent = pick(copy.errorMessage);
      status.className = 'newsletter-form__status is-error';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

// The three parts (© + year, brand, rights) read in reverse order between the two
// languages — Arabic's natural reading order puts the rights clause first with the legal
// attribution trailing, not the "©" mark leading like an English copyright line does.
function footerCopyrightHtml(site) {
  const year = new Date().getFullYear();
  const brand = escapeHtml(pick(site.brand.fullTitle));
  const rights = escapeHtml(pick(site.footer.rights));
  return isRTL() ? `${rights} · ${brand} © ${year}` : `© ${year} ${brand} · ${rights}`;
}

export function renderFooter(container, site) {
  const c = site.contact || {};
  const socialsHtml = socialLinksHtml(c.socials);

  container.innerHTML = `
    <div class="footer-top">
      <a href="/" class="footer-brand-block" aria-label="${escapeHtml(pick(site.brand.fullTitle))}">
        <img class="footer-brand" src="/logo/look26/loader-mark.png" alt="77" />
        <span class="footer-tagline">${escapeHtml(pick(site.brand.fullTitle))}</span>
      </a>
      <nav class="footer-nav">
        <a href="/works" data-i18n="nav.works"></a>
        <a href="/#about" data-i18n="nav.about"></a>
        <a href="/#partners" data-i18n="nav.partners"></a>
        <a href="/#contact" data-i18n="nav.contact"></a>
      </nav>
      ${socialsHtml ? `<div class="footer-socials">${socialsHtml}</div>` : ''}
    </div>
    <div class="footer-bottom">
      <p class="footer-copyright">${footerCopyrightHtml(site)}</p>
      ${c.email ? `<a class="footer-email" href="mailto:${c.email}">${escapeHtml(c.email)}</a>` : ''}
    </div>
  `;
  applyTranslations(container);
}

export function renderHomeSections(root, data) {
  renderAbout(root.querySelector('#about-content'), data.site);
  renderSelectedWorks(root.querySelector('#selected-works-content'), data);
  renderPartners(root.querySelector('#partners-content'), data);
  renderContact(root.querySelector('#contact-content'), data.site);
  renderFooter(root.querySelector('#site-footer'), data.site);
  applyTranslations(root);
}
