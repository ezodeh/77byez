import { cpSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// api/*.php lives outside public/, so Vite never copies it into dist/ on its own.
// The deployed (and locally-tested-via-PHP) layout needs api/ as a sibling of
// index.html/admin/ etc. — see api/_config.php's DATA_DIR/MEDIA_DIR resolution — so
// dist/ has to be a fully self-contained, deployable copy of that layout.
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, 'api');
const dest = join(root, 'dist', 'api');

if (!existsSync(src)) {
  throw new Error(`[copyApi] source folder missing: ${src}`);
}
cpSync(src, dest, { recursive: true });
console.log('[copyApi] copied api/ -> dist/api/');
