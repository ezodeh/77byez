<?php
// Dev-only router for `npm run php` (php -S ... -t dist router.php). PHP's built-in
// server doesn't read .htaccess at all, so without this, none of the pretty URLs
// (/admin, /works, /work/<id>) resolve — only real Apache hosting applies .htaccess
// directly, so this file is never part of a deployment.
$root = $_SERVER['DOCUMENT_ROOT'];
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Real files — assets, media, and api/*.php — are served/executed as-is.
if ($uri !== '/' && file_exists($root . $uri) && !is_dir($root . $uri)) {
    return false;
}
if (strpos($uri, '/api/') === 0) {
    return false; // let the built-in server 404 rather than silently swallow bad API paths
}

header('Content-Type: text/html; charset=utf-8');
if (preg_match('#^/work/[A-Za-z0-9_-]+/?$#', $uri)) {
    readfile($root . '/work.html');
} elseif (preg_match('#^/works/?$#', $uri)) {
    readfile($root . '/works.html');
} elseif (preg_match('#^/admin/?$#', $uri)) {
    readfile($root . '/admin/index.html');
} elseif (!is_dir($root . $uri)) {
    readfile($root . '/index.html');
} else {
    return false;
}
return true;