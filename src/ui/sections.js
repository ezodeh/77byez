import { pick, tr, applyTranslations } from './language.js';
import { featuredWorks } from '../data/model.js';
import { escapeHtml } from './format.js';
import { workCardHtml, wireWorkCards } from './workCard.js';

export function renderAbout(container, site) {
  const about = site.about;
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
          ${about.roles.map((r) => `<li>${escapeHtml(pick(r))}</li>`).join('')}
        </ul>
      </div>
    </div>
  `;
}

export function renderSelectedWorks(container, data) {
  const { site, works } = data;
  const featured = featuredWorks(works.works).slice(0, 8);
  container.innerHTML = `
    <div class="section-head">
      <span class="eyebrow">${escapeHtml(pick(site.selectedWorks.subtitle))}</span>
      <h2>${escapeHtml(pick(site.selectedWorks.title))}</h2>
    </div>
    <div class="work-grid">
      ${featured.map((w, i) => workCardHtml(w, works.domains, i)).join('')}
    </div>
    <div class="section-cta">
      <a href="/works" class="btn hairline">${escapeHtml(pick(site.selectedWorks.allWorksCta))}</a>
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
      ${list.map((p, i) => `
        <div class="partner-tile hairline reveal-item" style="--reveal-index:${i % 8}">
          ${p.logo ? `<img src="${p.logo}" alt="${escapeHtml(pick(p.name))}" loading="lazy" />` : `<span>${escapeHtml(pick(p.name))}</span>`}
        </div>
      `).join('')}
    </div>
  `;
}

export function renderContact(container, site) {
  const c = site.contact;
  const socialsHtml = (c.socials || []).map((s) => `<a class="chip hairline" href="${s.url}" target="_blank" rel="noopener">${escapeHtml(s.platform)}</a>`).join('');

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
        ${c.email ? `<a class="contact-email hairline" href="mailto:${c.email}">${c.email}</a>` : ''}
        <div class="contact-socials">${socialsHtml}</div>
      </div>
    </div>
  `;

  wireContactForm(container, c);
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

export function renderFooter(container, site) {
  container.innerHTML = `
    <div class="footer-brand spectral-text">77</div>
    <p>${escapeHtml(pick(site.brand.fullTitle))} — © ${new Date().getFullYear()} · ${escapeHtml(pick(site.footer.rights))}</p>
  `;
}

export function renderHomeSections(root, data) {
  renderAbout(root.querySelector('#about-content'), data.site);
  renderSelectedWorks(root.querySelector('#selected-works-content'), data);
  renderPartners(root.querySelector('#partners-content'), data);
  renderContact(root.querySelector('#contact-content'), data.site);
  renderFooter(root.querySelector('#site-footer'), data.site);
  applyTranslations(root);
}