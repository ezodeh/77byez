// Dev-only QA helper: page.screenshot() is unreliable for the gallery canvas in this
// sandbox (CDP capture races the WebGL buffer even with preserveDrawingBuffer on and the
// render loop stopped — confirmed via direct gl.readPixels() showing correct output while
// every page.screenshot() variant returned a blank frame). canvas.toDataURL() reads the
// buffer directly and works reliably instead.
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';

const SCRATCH = '/tmp/claude-0/-home-user-77byez/df44ac4a-c1c4-58c3-8fab-14f8dd03900b/scratchpad';
const url = process.argv[2] || 'http://localhost:5173/';
const outName = process.argv[3] || 'shot.png';
const tier = process.argv[4] || 'HIGH';

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
if (tier !== 'auto') await page.addInitScript((t) => localStorage.setItem('77c-tier-override', t), tier);
const errors = [];
page.on('pageerror', (err) => errors.push('[pageerror] ' + err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push('[console.error] ' + msg.text()); });

await page.goto(url, { waitUntil: 'load', timeout: 15000 });
await page.bringToFront();

const deadline = Date.now() + 25000;
while (Date.now() < deadline) {
  const ready = await page.evaluate(() => {
    const gl = document.getElementById('gallery-loading');
    const pl = document.getElementById('page-loader');
    const glOk = !gl || getComputedStyle(gl).opacity === '0';
    const plOk = !pl || getComputedStyle(pl).opacity === '0';
    return glOk && plOk;
  });
  if (ready) break;
  await page.waitForTimeout(300);
}

const result = await page.evaluate(async () => {
  const app = window.__gallery;
  if (app?.logo?.ready) await app.logo.ready;
  if (app?.composer) app.composer.render();
  const canvas = document.querySelector('canvas.gallery-canvas');
  if (!canvas) return { dataUrl: null };
  return { dataUrl: canvas.toDataURL('image/png') };
});

if (result.dataUrl) {
  const b64 = result.dataUrl.replace(/^data:image\/png;base64,/, '');
  writeFileSync(`${SCRATCH}/${outName}`, Buffer.from(b64, 'base64'));
  console.log('wrote', `${SCRATCH}/${outName}`);
} else {
  console.log('no canvas.gallery-canvas found — page may not have booted the gallery.');
}
console.log('ERRORS:', errors.length ? errors.join('\n') : '(none)');
await browser.close();
