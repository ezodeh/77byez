<?php
declare(strict_types=1);

// All admin-editable content is JSON on disk — no database. See docs/GALLERY_BRIEF.md.
// Deployed layout puts data/ and media/ as siblings of api/ (see the brief's deploy
// note); the repo/dev layout keeps them under public/ so `vite dev` serves them too.
//
// Which one to use must be decided by a signal that can't itself be empty/missing yet,
// or the very first upload to a fresh deploy breaks: media/ holds only admin-uploaded
// content, so it's gitignored and the build never populates it — on a brand new server
// (or right after re-deploying a fresh dist/ over the old one) it simply doesn't exist
// yet. Checking is_dir($deployed) treated that as "not deployed" and fell back to the
// dev path, which doesn't exist in a built dist/ output either (Vite flattens public/'s
// contents into dist/'s root, it never creates a dist/public/) — PHP then silently
// mkdir'd that dead-end path and every upload 404'd, since the URL upload.php hands back
// always assumes the deployed /media/ location. A repo-vs-dist distinction that isn't
// itself data-dependent: only the repo/dev tree has a public/ folder at all; a built
// dist/ output never does, uploads or not.
function resolve_sibling_dir(string $deployed, string $dev): string {
    return is_dir(dirname($dev)) ? $dev : $deployed;
}
define('DATA_DIR', resolve_sibling_dir(__DIR__ . '/../data', __DIR__ . '/../public/data'));
define('MEDIA_DIR', resolve_sibling_dir(__DIR__ . '/../media', __DIR__ . '/../public/media'));
define('SNAPSHOT_DIR', DATA_DIR . '/.snapshots');
define('ALLOWED_JSON_FILES', ['works', 'partners', 'site']);

// Real secrets live in api/_secrets.php (gitignored, never committed). Copy
// _secrets.example.php to get started. Without it the admin login simply refuses
// every password — a safe default, never an open one.
$secretsFile = __DIR__ . '/_secrets.php';
$secrets = file_exists($secretsFile) ? (require $secretsFile) : [];

define('ADMIN_USERNAME', $secrets['admin_username'] ?? (getenv('ADMIN_USERNAME') ?: 'admin'));
define('ADMIN_PASSWORD_HASH', $secrets['admin_password_hash'] ?? (getenv('ADMIN_PASSWORD_HASH') ?: null));
define('CONTACT_TO_EMAIL', $secrets['contact_to_email'] ?? (getenv('CONTACT_TO_EMAIL') ?: null));

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']),
]);
