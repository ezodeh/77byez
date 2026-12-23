// Ties together the different "paste a link" embed sources supported by the panel
// builder — YouTube (src/data/youtube.js) plus Instagram and a generic fallback for
// everything else (Vimeo, TikTok, Facebook, or any URL that's already iframe-embeddable).
// Shared by the admin's panel builder / bulk importer (2D) and the gallery's popup (2D
// DOM, for real playback) — the 3D panel itself only ever shows a static thumbnail/tile,
// since a live iframe can't be sampled into a WebGL texture.
import { youtubeId, youtubeThumbUrl, youtubeEmbedUrl } from './youtube.js';

const INSTAGRAM_RE = /instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/;

export function instagramId(url) {
  const m = String(url || '').match(INSTAGRAM_RE);
  return m ? m[1] : null;
}

// Undocumented but long-stable convention — returns the post's own cover image
// directly, no API key needed (Instagram's real oEmbed API has required one since 2020).
export function instagramThumbUrl(url) {
  const id = instagramId(url);
  return id ? `https://www.instagram.com/p/${id}/media/?size=l` : '';
}

export function instagramEmbedUrl(url) {
  const id = instagramId(url);
  return id ? `https://www.instagram.com/p/${id}/embed/` : url;
}

const VIMEO_RE = /vimeo\.com\/(?:video\/)?(\d+)/;
const TIKTOK_RE = /tiktok\.com\/.+\/video\/(\d+)/;

function vimeoId(url) {
  const m = String(url || '').match(VIMEO_RE);
  return m ? m[1] : null;
}
function tiktokId(url) {
  const m = String(url || '').match(TIKTOK_RE);
  return m ? m[1] : null;
}

// Classifies a pasted link into the best-supported item type — 'youtube' and
// 'instagram' get a real thumbnail on the 3D panel; anything else falls back to
// 'embed', a generic placeholder tile there with the real thing shown in the popup.
export function detectEmbedType(url) {
  if (youtubeId(url)) return 'youtube';
  if (instagramId(url)) return 'instagram';
  return 'embed';
}

export function embedThumbUrl(item) {
  if (item.type === 'youtube') return youtubeThumbUrl(item.src);
  if (item.type === 'instagram') return instagramThumbUrl(item.src);
  return '';
}

// The iframe src the popup actually plays for any embeddable panelLayout item. Vimeo and
// TikTok are recognized here by URL pattern independent of the stored item type (which
// only needs to distinguish "has a real thumbnail" from "generic tile") — their regular
// watch-page URLs refuse to be framed at all, only their dedicated player URL works, so
// a plain passthrough wouldn't actually play. Anything else not recognized is passed
// through as-is — the admin should paste the platform's own "embed" URL for those if the
// direct link doesn't display, since most sites block framing their regular pages.
export function embedIframeUrl(item) {
  if (item.type === 'youtube') return youtubeEmbedUrl(item.src);
  if (item.type === 'instagram') return instagramEmbedUrl(item.src);
  const vId = vimeoId(item.src);
  if (vId) return `https://player.vimeo.com/video/${vId}`;
  const tId = tiktokId(item.src);
  if (tId) return `https://www.tiktok.com/embed/v2/${tId}`;
  return item.src;
}

export function embedHostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'embed';
  }
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'");
}

// Each platform's own "Embed" button hands you a chunk of HTML (a <blockquote>/<iframe>
// plus a loader <script>), not a plain link — pasting that whole snippet is exactly what
// "embed code" means, so the paste-a-link field needs to accept it too, not just a bare
// URL. The canonical post/video URL always lives in one particular attribute per
// platform (data-instgrm-permalink for Instagram, cite for TikTok, src for a YouTube/
// Vimeo <iframe>, href for a Twitter/X <blockquote>) — checked in that priority order
// since a snippet can contain more than one attribute in the list (an Instagram
// blockquote's body also has a plain <a href> pointing at the same post).
const EMBED_CODE_ATTR_RE = /(?:data-instgrm-permalink|cite|src|data-href|href)\s*=\s*["']([^"']+)["']/i;

export function extractEmbedUrl(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  const attrMatch = text.match(EMBED_CODE_ATTR_RE);
  if (attrMatch) return decodeHtmlEntities(attrMatch[1]);
  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
  return urlMatch ? decodeHtmlEntities(urlMatch[0]) : '';
}

// Narrower version for scanning bulk-import info.txt line by line: only the attribute
// that's guaranteed to appear exactly once in a real embed snippet (its opening tag),
// so a multi-line paste's inner body (which often repeats an <a href> to the same URL)
// can't produce a second, duplicate embed from the same block.
const EMBED_CODE_OPEN_TAG_RE = /(?:data-instgrm-permalink|cite)\s*=\s*["']([^"']+)["']|<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i;

export function extractEmbedUrlFromLine(line) {
  const text = String(line || '').trim();
  if (!text) return '';
  if (/^https?:\/\//i.test(text)) return text;
  const m = text.match(EMBED_CODE_OPEN_TAG_RE);
  if (!m) return '';
  return decodeHtmlEntities(m[1] || m[2]);
}
