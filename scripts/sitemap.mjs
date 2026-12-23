// Final build step: writes sitemap.xml and promotes public/_htaccess to
// dist/.htaccess (kept as a non-dotfile in source so every tool copies it reliably).
import { readFile, writeFile, rename, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dist = resolve(root, 'dist');

const SITE_URL = process.env.SITE_URL || '';

async function writeSitemap() {
  const works = JSON.parse(await readFile(resolve(dist, 'data/works.json'), 'utf-8'));
  const urls = ['/', '/works', ...works.works.map((w) => `/work/${w.id}`)];
  const body = urls.map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
  await writeFile(resolve(dist, 'sitemap.xml'), xml, 'utf-8');
  console.log(`[sitemap] wrote ${urls.length} URLs to dist/sitemap.xml`);
}

async function promoteHtaccess() {
  const src = resolve(dist, '_htaccess');
  const dest = resolve(dist, '.htaccess');
  if (existsSync(src)) {
    await rename(src, dest);
    console.log('[sitemap] promoted _htaccess -> .htaccess');
  } else if (existsSync(resolve(root, 'public/_htaccess'))) {
    // Vite skipped the dotfile-adjacent copy entirely in this version — copy it directly.
    await copyFile(resolve(root, 'public/_htaccess'), dest);
    console.log('[sitemap] copied public/_htaccess -> dist/.htaccess directly');
  }
}

async function main() {
  await writeSitemap();
  await promoteHtaccess();
}

main().catch((err) => {
  console.error('[sitemap] failed:', err);
  process.exitCode = 1;
});
