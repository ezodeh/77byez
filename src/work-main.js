import './styles/base.css';
import { initLanguage, pick, onLangChange } from './ui/language.js';
import { renderHeader } from './ui/header.js';
import { loadAll } from './data/loader.js';
import { renderFooter } from './ui/sections.js';
import { renderArticle } from './ui/articlePage.js';

initLanguage();

function getWorkIdFromUrl() {
  const pathMatch = location.pathname.match(/\/work\/([A-Za-z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  return new URLSearchParams(location.search).get('id');
}

function updateMeta(data, work) {
  const brand = pick(data.site.brand.fullTitle);
  if (!work) {
    document.title = brand;
    return;
  }
  document.title = `${pick(work.title)} — ${brand}`;
  const desc = pick(work.article) ? pick(work.description) : pick(work.description);
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && desc) metaDesc.setAttribute('content', desc.replace(/<[^>]+>/g, '').slice(0, 200));
}

async function boot() {
  const data = await loadAll();
  const id = getWorkIdFromUrl();

  renderHeader(document.getElementById('app-header'), { site: data.site, page: 'work' });
  const work = renderArticle(document.getElementById('article-root'), data, id);
  updateMeta(data, work);
  renderFooter(document.getElementById('site-footer'), data.site);

  onLangChange(() => {
    renderArticle(document.getElementById('article-root'), data, id);
    updateMeta(data, work);
  });

  document.getElementById('page-loader').classList.add('hidden');
}

boot();
