// Post-build step: generates a static, crawlable snapshot per work at
// dist/work/<id>/index.html — real <title>/description/OG tags and a noscript
// body, while keeping the same script tags so JS-capable visitors (and Googlebot)
// still get the full client-rendered article. Runtime-read architecture means the
// JSON here only needs to match what ships in dist/data at build time.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');

function pick(bilingual, lang = 'ar') {
  if (!bilingual) return '';
  return bilingual[lang] || bilingual.en || bilingual.ar || '';
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str).replace(/\n/g, ' ');
}

async function main() {
  if (!existsSync(resolve(dist, 'work.html'))) {
    console.warn('[prerender] dist/work.html not found — skipping (did the build run?)');
    return;
  }

  const template = await readFile(resolve(dist, 'work.html'), 'utf-8');
  const works = JSON.parse(await readFile(resolve(dist, 'data/works.json'), 'utf-8'));
  const site = JSON.parse(await readFile(resolve(dist, 'data/site.json'), 'utf-8'));
  const brandFull = pick(site.brand.fullTitle);

  let count = 0;
  for (const work of works.works) {
    const title = `${pick(work.title)} — ${brandFull}`;
    const description = (pick(work.description) || pick(site.seo?.description) || '').slice(0, 200);
    const domainLabel = works.domains[work.domain] ? pick(works.domains[work.domain]) : work.domain;
    const image = work.cover && work.cover.src ? work.cover.src : '';

    let html = template
      .replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escapeAttr(description)}" />`);

    const metaBlock = `
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeAttr(title)}" />
    <meta property="og:description" content="${escapeAttr(description)}" />
    ${image ? `<meta property="og:image" content="${escapeAttr(image)}" />` : ''}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />
    <link rel="canonical" href="/work/${work.id}" />
  </head>`;
    html = html.replace('</head>', metaBlock);

    const noscript = `
    <noscript>
      <div style="padding:120px 24px 60px;max-width:720px;margin:0 auto;font-family:sans-serif;color:#eee;background:#08080a;">
        <p style="text-transform:uppercase;letter-spacing:.08em;font-size:.8rem;color:#9a9aa2;">${escapeHtml(domainLabel)} · ${work.year || ''}</p>
        <h1>${escapeHtml(pick(work.title))}</h1>
        ${pick(work.role) ? `<p>${escapeHtml(pick(work.role))}</p>` : ''}
        <p>${escapeHtml(pick(work.description))}</p>
        ${work.collaborators ? `<p>${escapeHtml(work.collaborators)}</p>` : ''}
        <p><a href="/works" style="color:#8b5cf6;">All works</a></p>
      </div>
    </noscript>
  <div id="article-root">`;
    html = html.replace('<div id="article-root">', noscript);

    const outDir = resolve(dist, 'work', work.id);
    await mkdir(outDir, { recursive: true });
    await writeFile(resolve(outDir, 'index.html'), html, 'utf-8');
    count += 1;
  }

  console.log(`[prerender] wrote ${count} static work snapshots to dist/work/<id>/index.html`);
}

main().catch((err) => {
  console.error('[prerender] failed:', err);
  process.exitCode = 1;
});
