import './styles/base.css';
import { initLanguage } from './ui/language.js';
import { renderHeader } from './ui/header.js';
import { loadAll } from './data/loader.js';
import { initPopup } from './ui/popup.js';
import { renderFooter } from './ui/sections.js';
import { renderWorksPage } from './ui/worksPage.js';
import { buildPanels } from './data/model.js';

initLanguage();

async function boot() {
  const data = await loadAll();

  renderHeader(document.getElementById('app-header'), { site: data.site, page: 'works' });
  renderWorksPage(document, data);
  renderFooter(document.getElementById('site-footer'), data.site);
  initPopup(document.getElementById('popup-root'), data, buildPanels(data.works));

  document.getElementById('page-loader').classList.add('hidden');
}

boot();
