import { state, saveFile } from '../state.js';
import { showToast } from '../toast.js';
import { confirmDialog } from '../modal.js';
import { escapeHtml } from '../../ui/format.js';

async function save(file, container, rerender) {
  try {
    await saveFile(file);
    showToast('Saved');
    if (rerender) renderPagesScreen(container);
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
}

function roleRowHtml(role, i) {
  return `
    <div class="admin-field-row" data-role-row="${i}">
      <div class="admin-field"><input class="admin-input" data-role-ar value="${escapeHtml(role.ar)}" placeholder="Role (Arabic)" /></div>
      <div class="admin-field" style="display:flex;gap:8px;">
        <input class="admin-input" data-role-en value="${escapeHtml(role.en)}" placeholder="Role (English)" />
        <button class="admin-btn admin-btn-sm admin-btn-danger" data-remove-role="${i}">✕</button>
      </div>
    </div>
  `;
}

function socialRowHtml(social, i) {
  return `
    <div class="admin-field-row" data-social-row="${i}">
      <div class="admin-field"><input class="admin-input" data-social-platform value="${escapeHtml(social.platform || '')}" placeholder="Platform (e.g. Instagram)" /></div>
      <div class="admin-field" style="display:flex;gap:8px;">
        <input class="admin-input" data-social-url value="${escapeHtml(social.url || '')}" placeholder="https://…" />
        <button class="admin-btn admin-btn-sm admin-btn-danger" data-remove-social="${i}">✕</button>
      </div>
    </div>
  `;
}

function partnerRowHtml(p) {
  const isIndividual = p.type === 'individual';
  return `
    <tr data-partner="${p.id}">
      <td><input class="admin-input" data-p-order type="number" value="${p.order || 0}" style="width:70px;" /></td>
      <td>
        <select class="admin-input" data-p-type>
          <option value="org" ${!isIndividual ? 'selected' : ''}>Organization</option>
          <option value="individual" ${isIndividual ? 'selected' : ''}>Individual</option>
        </select>
      </td>
      <td><input class="admin-input" data-p-ar value="${escapeHtml(p.name.ar)}" /></td>
      <td><input class="admin-input" data-p-en value="${escapeHtml(p.name.en)}" /></td>
      <td><input class="admin-input" data-p-logo value="${escapeHtml(p.logo || '')}" placeholder="/media/…" /></td>
      <td><input class="admin-input" data-p-link value="${escapeHtml(p.link || '')}" placeholder="Individual's social/profile URL" /></td>
      <td><button class="admin-btn admin-btn-sm admin-btn-danger" data-remove-partner="${p.id}">Delete</button></td>
    </tr>
  `;
}

export function renderPagesScreen(container) {
  const about = state.site.about;
  const contact = state.site.contact;
  const partners = state.partners.partners;

  container.innerHTML = `
    <div class="admin-header"><h1>Pages</h1></div>

    <div class="admin-card">
      <h3>Brand</h3>
      <div class="admin-field-row">
        <div class="admin-field"><label>Name (Arabic)</label><input class="admin-input" id="brand-name-ar" value="${escapeHtml(state.site.brand.name.ar)}" /></div>
        <div class="admin-field"><label>Name (English)</label><input class="admin-input" id="brand-name-en" value="${escapeHtml(state.site.brand.name.en)}" /></div>
      </div>
      <div class="admin-field-row">
        <div class="admin-field"><label>Tagline (Arabic)</label><input class="admin-input" id="brand-tag-ar" value="${escapeHtml(state.site.brand.tagline.ar)}" /></div>
        <div class="admin-field"><label>Tagline (English)</label><input class="admin-input" id="brand-tag-en" value="${escapeHtml(state.site.brand.tagline.en)}" /></div>
      </div>
      <button class="admin-btn admin-btn-primary" id="save-brand-btn">Save</button>
    </div>

    <div class="admin-card">
      <h3>About</h3>
      <div class="admin-field-row">
        <div class="admin-field"><label>Intro (Arabic)</label><textarea class="admin-textarea" rows="4" id="about-intro-ar">${escapeHtml(about.intro.ar)}</textarea></div>
        <div class="admin-field"><label>Intro (English)</label><textarea class="admin-textarea" rows="4" id="about-intro-en">${escapeHtml(about.intro.en)}</textarea></div>
      </div>
      <div class="admin-field-row">
        <div class="admin-field"><label>Journey (Arabic)</label><textarea class="admin-textarea" rows="4" id="about-journey-ar">${escapeHtml(about.journey.ar)}</textarea></div>
        <div class="admin-field"><label>Journey (English)</label><textarea class="admin-textarea" rows="4" id="about-journey-en">${escapeHtml(about.journey.en)}</textarea></div>
      </div>
      <h4>Roles</h4>
      <div id="roles-list">${about.roles.map(roleRowHtml).join('')}</div>
      <button class="admin-btn admin-btn-sm" id="add-role-btn">+ Add role</button>
      <div style="margin-top:16px;"><button class="admin-btn admin-btn-primary" id="save-about-btn">Save</button></div>
    </div>

    <div class="admin-card">
      <h3>Contact</h3>
      <div class="admin-field"><label>Email</label><input class="admin-input" id="contact-email" value="${escapeHtml(contact.email || '')}" /></div>
      <h4>Socials</h4>
      <div id="socials-list">${(contact.socials || []).map(socialRowHtml).join('')}</div>
      <button class="admin-btn admin-btn-sm" id="add-social-btn">+ Add social link</button>
      <div style="margin-top:16px;"><button class="admin-btn admin-btn-primary" id="save-contact-btn">Save</button></div>
    </div>

    <div class="admin-card" style="overflow-x:auto;">
      <div class="admin-toolbar"><h3 style="margin:0;">Partners</h3><span class="admin-nav-spacer"></span><button class="admin-btn admin-btn-primary" id="add-partner-btn">+ Add partner</button></div>
      <table class="admin-table">
        <thead><tr><th>Order</th><th>Type</th><th>Name (AR)</th><th>Name (EN)</th><th>Logo path</th><th>Link (individuals)</th><th></th></tr></thead>
        <tbody id="partners-body">${partners.map(partnerRowHtml).join('')}</tbody>
      </table>
      <div style="margin-top:12px;"><button class="admin-btn admin-btn-primary" id="save-partners-btn">Save partners</button></div>
    </div>
  `;

  container.querySelector('#save-brand-btn').addEventListener('click', async () => {
    state.site.brand.name = { ar: container.querySelector('#brand-name-ar').value, en: container.querySelector('#brand-name-en').value };
    state.site.brand.tagline = { ar: container.querySelector('#brand-tag-ar').value, en: container.querySelector('#brand-tag-en').value };
    state.site.brand.fullTitle = { ar: `${state.site.brand.name.ar} - ${state.site.brand.tagline.ar}`, en: `${state.site.brand.name.en} ${state.site.brand.tagline.en}` };
    await save('site', container, true);
  });

  container.querySelector('#add-role-btn').addEventListener('click', () => {
    about.roles.push({ ar: '', en: '' });
    renderPagesScreen(container);
  });
  container.querySelectorAll('[data-remove-role]').forEach((btn) => btn.addEventListener('click', () => {
    about.roles.splice(Number(btn.dataset.removeRole), 1);
    renderPagesScreen(container);
  }));
  container.querySelector('#save-about-btn').addEventListener('click', async () => {
    about.intro = { ar: container.querySelector('#about-intro-ar').value, en: container.querySelector('#about-intro-en').value };
    about.journey = { ar: container.querySelector('#about-journey-ar').value, en: container.querySelector('#about-journey-en').value };
    container.querySelectorAll('[data-role-row]').forEach((row, i) => {
      about.roles[i] = { ar: row.querySelector('[data-role-ar]').value, en: row.querySelector('[data-role-en]').value };
    });
    await save('site', container, true);
  });

  container.querySelector('#add-social-btn').addEventListener('click', () => {
    contact.socials = contact.socials || [];
    contact.socials.push({ platform: '', url: '' });
    renderPagesScreen(container);
  });
  container.querySelectorAll('[data-remove-social]').forEach((btn) => btn.addEventListener('click', () => {
    contact.socials.splice(Number(btn.dataset.removeSocial), 1);
    renderPagesScreen(container);
  }));
  container.querySelector('#save-contact-btn').addEventListener('click', async () => {
    contact.email = container.querySelector('#contact-email').value.trim();
    container.querySelectorAll('[data-social-row]').forEach((row, i) => {
      contact.socials[i] = { platform: row.querySelector('[data-social-platform]').value, url: row.querySelector('[data-social-url]').value };
    });
    await save('site', container, true);
  });

  container.querySelector('#add-partner-btn').addEventListener('click', () => {
    const nextNum = partners.length + 1;
    partners.push({ id: `p${String(nextNum).padStart(2, '0')}`, name: { ar: '', en: '' }, type: 'org', count: 0, logo: '', order: nextNum });
    renderPagesScreen(container);
  });
  container.querySelectorAll('[data-remove-partner]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!confirmDialog('Remove this partner?')) return;
    state.partners.partners = partners.filter((p) => p.id !== btn.dataset.removePartner);
    await save('partners', container, true);
  }));
  container.querySelector('#save-partners-btn').addEventListener('click', async () => {
    container.querySelectorAll('#partners-body tr').forEach((row) => {
      const p = partners.find((x) => x.id === row.dataset.partner);
      if (!p) return;
      p.order = Number(row.querySelector('[data-p-order]').value) || 0;
      p.type = row.querySelector('[data-p-type]').value;
      p.name = { ar: row.querySelector('[data-p-ar]').value, en: row.querySelector('[data-p-en]').value };
      p.logo = row.querySelector('[data-p-logo]').value.trim();
      p.link = row.querySelector('[data-p-link]').value.trim();
    });
    await save('partners', container, true);
  });
}
