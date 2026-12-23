import { state } from '../state.js';
import { openLayoutEditor } from '../layoutEditor.js';

export function renderDashboard(container) {
  const works = state.works.works;
  const domains = Object.keys(state.works.domains);
  const featured = works.filter((w) => w.featured).length;
  const missingMedia = works.filter((w) => !(w.cover && w.cover.src) && !(w.media && w.media.length)).length;
  const missingArticle = works.filter((w) => !(w.article && (w.article.ar || w.article.en))).length;
  const panelCount = new Set(works.map((w) => w.group || w.id)).size;

  container.innerHTML = `
    <div class="admin-header"><h1>Dashboard</h1></div>
    <div class="admin-card">
      <div class="admin-stat-grid">
        <div class="admin-stat"><strong>${works.length}</strong><span>Works</span></div>
        <div class="admin-stat"><strong>${panelCount}</strong><span>Panels</span></div>
        <div class="admin-stat"><strong>${domains.length}</strong><span>Domains</span></div>
        <div class="admin-stat"><strong>${featured}</strong><span>Featured</span></div>
        <div class="admin-stat"><strong>${state.partners.partners.length}</strong><span>Partners</span></div>
      </div>
    </div>
    <div class="admin-card">
      <h3>Needs attention</h3>
      <ul class="admin-warning-list">
        <li>${missingMedia} work(s) have no cover image or media yet</li>
        <li>${missingArticle} work(s) have no full article text yet</li>
        <li>${featured === 0 ? 'No works are marked "Featured" — the homepage falls back to the 6 most recent' : `${featured} work(s) marked Featured`}</li>
      </ul>
    </div>
    <div class="admin-card admin-card--highlight">
      <h3>3D gallery controls</h3>
      <p style="color:var(--ink-faint);font-size:.82rem;margin-top:-6px;">
        Add photos/videos to a panel, set what's on its lectern, or rearrange the whole
        room from directly above.
      </p>
      <div class="admin-toolbar">
        <button class="admin-btn admin-btn-primary" id="quick-open-layout-editor">Open bird's-eye layout editor</button>
        <a href="#works" class="admin-btn">Edit a work's panel &amp; lectern</a>
      </div>
    </div>
    <div class="admin-card">
      <h3>Quick links</h3>
      <div class="admin-toolbar">
        <a href="#works" class="admin-btn">Manage works</a>
        <a href="#media" class="admin-btn">Media &amp; panels</a>
        <a href="#panels" class="admin-btn">Gallery layout</a>
        <a href="#pages" class="admin-btn">Pages &amp; partners</a>
        <a href="#backup" class="admin-btn">Backup</a>
      </div>
    </div>
  `;

  container.querySelector('#quick-open-layout-editor').addEventListener('click', () => openLayoutEditor());
}
