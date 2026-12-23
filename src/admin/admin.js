import '../styles/admin.css';
import { api } from './api.js';
import { loadState } from './state.js';
import { renderDashboard } from './screens/dashboard.js';
import { renderWorksScreen } from './screens/works.js';
import { renderMediaScreen } from './screens/media.js';
import { renderPanelsScreen } from './screens/panels.js';
import { renderArticlesScreen } from './screens/articles.js';
import { renderPagesScreen } from './screens/pages.js';
import { renderAppearanceScreen } from './screens/appearance.js';
import { renderBackupScreen } from './screens/backup.js';

const SCREENS = {
  dashboard: { label: 'Dashboard', render: renderDashboard },
  works: { label: 'Works', render: renderWorksScreen },
  media: { label: 'Media & Panels', render: renderMediaScreen },
  panels: { label: 'Gallery Layout', render: renderPanelsScreen },
  articles: { label: 'Articles', render: renderArticlesScreen },
  pages: { label: 'Pages', render: renderPagesScreen },
  appearance: { label: 'Appearance', render: renderAppearanceScreen },
  backup: { label: 'Backup', render: renderBackupScreen },
};

const root = document.getElementById('admin-root');

function currentRoute() {
  const hash = location.hash.replace('#', '');
  return SCREENS[hash] ? hash : 'dashboard';
}

function renderShell() {
  root.innerHTML = `
    <div class="admin-shell">
      <nav class="admin-sidebar">
        <div class="admin-brand"><span class="spectral-text">77</span> Admin</div>
        ${Object.entries(SCREENS).map(([key, s]) => `<a class="admin-nav-btn" data-route="${key}" href="#${key}">${s.label}</a>`).join('')}
        <div class="admin-nav-spacer"></div>
        <button class="admin-logout" id="logout-btn">Log out</button>
      </nav>
      <main class="admin-main" id="admin-content"></main>
    </div>
  `;
  root.querySelector('#logout-btn').addEventListener('click', async () => {
    await api.logout();
    renderLogin();
  });
  renderRoute();
}

function renderRoute() {
  const route = currentRoute();
  root.querySelectorAll('[data-route]').forEach((el) => el.classList.toggle('active', el.dataset.route === route));
  SCREENS[route].render(document.getElementById('admin-content'));
}

window.addEventListener('hashchange', () => {
  if (root.querySelector('.admin-shell')) renderRoute();
});

function renderLogin(errorMsg = '') {
  root.innerHTML = `
    <div class="admin-login-screen">
      <div class="admin-login-card admin-card">
        <div class="spectral-text" style="font-size:2rem;font-weight:700;">77</div>
        <h2>Control Panel</h2>
        <form id="login-form">
          <div class="admin-field">
            <label>Username</label>
            <input class="admin-input" type="text" id="login-username" autocomplete="username" autofocus />
          </div>
          <div class="admin-field">
            <label>Password</label>
            <input class="admin-input" type="password" id="login-password" autocomplete="current-password" />
          </div>
          <button class="admin-btn admin-btn-primary" type="submit" style="width:100%;">Log in</button>
          <p class="admin-login-error">${errorMsg}</p>
        </form>
      </div>
    </div>
  `;
  root.querySelector('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = root.querySelector('#login-username').value;
    const password = root.querySelector('#login-password').value;
    try {
      await api.login(username, password);
      await boot();
    } catch (err) {
      renderLogin(err.body?.error === 'admin_not_configured'
        ? 'Admin password not configured yet — see api/_secrets.example.php'
        : 'Incorrect username or password');
    }
  });
}

function renderUnreachable() {
  root.innerHTML = `
    <div class="admin-login-screen">
      <div class="admin-login-card admin-card">
        <div class="spectral-text" style="font-size:2rem;font-weight:700;">77</div>
        <h2>Control Panel</h2>
        <p class="admin-login-error" style="display:block;">
          Can't reach the API. This panel needs a PHP-capable server (the api/*.php
          files) — running the front end alone (e.g. <code>npm run dev</code>, <code>npm
          run preview</code>, or a static host) isn't enough. From the project root, run
          <code>npm run build</code> then <code>npm run php</code>, and open
          <code>http://localhost:8080/admin</code>. On real hosting (Apache/PHP, e.g.
          Hostinger), just upload the contents of <code>dist/</code> — it works there
          directly.
        </p>
        <button class="admin-btn admin-btn-primary" id="retry-btn" style="width:100%;">Retry</button>
      </div>
    </div>
  `;
  root.querySelector('#retry-btn').addEventListener('click', boot);
}

async function boot() {
  let authResult;
  try {
    authResult = await api.checkAuth();
  } catch {
    renderUnreachable();
    return;
  }
  if (!authResult?.authenticated) {
    renderLogin();
    return;
  }
  await loadState();
  renderShell();
}

boot();
