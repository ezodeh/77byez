import { api } from './api.js';
import { measureImageAspect, measureVideoAspect, fitAspectToBox } from '../data/mediaAspect.js';
import { detectEmbedType, extractEmbedUrlFromLine } from '../data/embeds.js';

export const BULK_CANVAS_W = 300;
export const BULK_CANVAS_H = 445;
export const INFO_FILENAME = 'info.txt';

// One combined "form" file per work-folder — labeled fields (English or Arabic label
// both recognized) plus any number of link/embed-code lines, each becoming an embed. A
// description keeps accumulating lines until a blank line or the next recognized field,
// so a multi-line paragraph works too.
const AR_DESC_RE = /^(?:description[\s_-]*ar|الوصف\s*(?:بال)?عربي?|وصف\s*عربي?)\s*:\s*(.*)$/i;
const EN_DESC_RE = /^(?:description[\s_-]*en|الوصف\s*(?:بال)?(?:انجليزي|انكليزي)|وصف\s*(?:انجليزي|انكليزي))\s*:\s*(.*)$/i;
const LINK_RE = /^(?:link|رابط|الرابط|لينك)\s*:\s*(.*)$/i;

export function parseInfoText(content) {
  const result = { descriptionAr: '', descriptionEn: '', link: '', embedUrls: [] };
  let current = null;
  String(content || '').split('\n').forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) { current = null; return; }
    let m;
    if ((m = line.match(AR_DESC_RE))) { result.descriptionAr = m[1].trim(); current = 'descriptionAr'; return; }
    if ((m = line.match(EN_DESC_RE))) { result.descriptionEn = m[1].trim(); current = 'descriptionEn'; return; }
    if ((m = line.match(LINK_RE))) { result.link = m[1].trim(); current = null; return; }
    // A bare link, or a line from a pasted platform embed-code block (its opening tag —
    // e.g. Instagram's data-instgrm-permalink, TikTok's cite, a YouTube/Vimeo iframe's
    // src) — the rest of a pasted embed-code block's lines have nothing to extract and
    // fall through undisturbed (no `current` field is active for them either).
    const embedUrl = extractEmbedUrlFromLine(line);
    if (embedUrl) { result.embedUrls.push(embedUrl); current = null; return; }
    if (current) result[current] = result[current] ? `${result[current]}\n${line}` : line;
  });
  return result;
}

// Uploads every image/video in `files`, parses one info.txt if present, and applies all
// of it to `work` (panelLayout items + description/link) — pure data mutation, no
// save/re-render, so both the per-work and the all-works bulk importers can share it.
// `onProgress(text, fraction)` is optional; errors are collected, not thrown, so one bad
// file doesn't abort the rest of the batch.
export async function importFilesIntoWork(work, files, onProgress) {
  const mediaFiles = [];
  const infoFile = files.find((f) => f.name.toLowerCase() === INFO_FILENAME);
  files.forEach((file) => {
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) mediaFiles.push(file);
  });

  let parsed = null;
  if (infoFile) {
    parsed = parseInfoText(await infoFile.text());
    if (parsed.descriptionAr) work.description.ar = parsed.descriptionAr;
    if (parsed.descriptionEn) work.description.en = parsed.descriptionEn;
    if (parsed.link) work.link = parsed.link;
  }

  work.panelLayout = work.panelLayout || [];
  let nextId = work.panelLayout.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0) + 1;
  let cascadeStep = 0;
  const placeItem = (type, src, w, h) => {
    const step = (cascadeStep++ % 6) * 0.06;
    work.panelLayout.push({
      id: nextId++, type, src,
      x: Math.min(0.1 + step, 1 - w),
      y: Math.min(0.1 + step, 1 - h),
      w, h, rot: 0,
    });
  };

  const errors = [];
  let uploaded = 0;
  for (let i = 0; i < mediaFiles.length; i++) {
    const file = mediaFiles[i];
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    try {
      onProgress?.(`${file.name} (${i + 1}/${mediaFiles.length})`, i / Math.max(1, mediaFiles.length));
      const result = await api.upload(work.id, file, (frac) => onProgress?.(`${file.name} (${i + 1}/${mediaFiles.length})… ${Math.round(frac * 100)}%`, (i + frac) / Math.max(1, mediaFiles.length)));
      const naturalAspect = type === 'video' ? await measureVideoAspect(result.path) : await measureImageAspect(result.path);
      const { w, h } = fitAspectToBox(naturalAspect, BULK_CANVAS_W, BULK_CANVAS_H);
      placeItem(type, result.path, w, h);
      uploaded++;
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
  }

  const embedUrls = parsed?.embedUrls || [];
  embedUrls.forEach((url) => {
    const type = detectEmbedType(url);
    const { w, h } = fitAspectToBox(type === 'instagram' ? 1 : 16 / 9, BULK_CANVAS_W, BULK_CANVAS_H);
    placeItem(type, url, w, h);
  });

  return {
    uploaded,
    embeds: embedUrls.length,
    hasInfo: !!infoFile,
    setDescription: !!(parsed?.descriptionAr || parsed?.descriptionEn),
    setLink: !!parsed?.link,
    errors,
  };
}
