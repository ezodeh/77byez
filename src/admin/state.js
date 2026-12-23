import { loadAll, clearCache } from '../data/loader.js';
import { api } from './api.js';

export const state = {
  works: null, // { domains, groups, works }
  partners: null, // { partners }
  site: null,
  dirty: { works: false, partners: false, site: false },
};

export async function loadState() {
  clearCache();
  const data = await loadAll();
  state.works = data.works;
  state.partners = data.partners;
  state.site = data.site;
  state.dirty = { works: false, partners: false, site: false };
}

export function markDirty(file) {
  state.dirty[file] = true;
}

export async function saveFile(file) {
  await api.save(file, state[file]);
  state.dirty[file] = false;
}

export function nextWorkId() {
  const nums = state.works.works.map((w) => parseInt(w.id.replace(/\D/g, ''), 10) || 0);
  const max = nums.length ? Math.max(...nums) : 0;
  return `w${String(max + 1).padStart(2, '0')}`;
}

export function emptyWork(overrides = {}) {
  return {
    id: nextWorkId(),
    title: { ar: '', en: '' },
    domain: Object.keys(state.works.domains)[0],
    raw_type: '',
    year: new Date().getFullYear(),
    role: { ar: '', en: '' },
    description: { ar: '', en: '' },
    collaborators: '',
    tools: [],
    cover: { src: '', aspect: '' },
    media: [],
    link: '',
    featured: false,
    order: state.works.works.length + 1,
    group: null,
    adjacency: null,
    lectern: 'popup',
    fliphtml_url: '',
    article: { ar: '', en: '' },
    ...overrides,
  };
}
