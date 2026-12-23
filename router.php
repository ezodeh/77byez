<?php
// Dev-only router for `npm run php` (php -S ... -t dist router.php). PHP's built-in
// server doesn't read .htaccess at all, so without this, none of the pretty URLs
// (/admin, /works, /work/<id>) resolve — only real Apache hosting applies .htaccess
// directly, so this file is never part of a deployment.
$root = $_SERVER['DOCUMENT_ROOT'];
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Video/audio needs real byte-range support: browsers commonly fetch a file's trailing
// metadata (or seek) via a Range request before they'll play it, especially for a video
// straight off a phone/camera that wasn't re-muxed with its index up front. PHP's built-in
// server ignores the Range header entirely and always sends the whole file back with 200 —
// real Apache hosting (production) honors it natively, so this keeps local preview honest
// about how uploaded media will actually behave once deployed.
if (strpos($uri, '/media/') === 0 && file_exists($root . $uri) && !is_dir($root . $uri)) {
    serve_with_range($root . $uri);
    return true;
}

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

function serve_with_range(string $path): void {
    $size = filesize($path);
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path) ?: 'application/octet-stream';
    header("Content-Type: $mime");
    header('Accept-Ranges: bytes');

    $start = 0;
    $end = $size - 1;
    $status = 200;
    if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m) && ($m[1] !== '' || $m[2] !== '')) {
        if ($m[1] === '') {
            // Suffix range, e.g. "bytes=-500" — the last 500 bytes.
            $start = $size - (int)$m[2];
            $end = $size - 1;
        } else {
            $start = (int)$m[1];
            $end = $m[2] === '' ? $size - 1 : (int)$m[2];
        }
        $start = max(0, min($start, $size - 1));
        $end = max($start, min($end, $size - 1));
        $status = 206;
    }

    http_response_code($status);
    header('Content-Length: ' . ($end - $start + 1));
    if ($status === 206) {
        header("Content-Range: bytes $start-$end/$size");
    }

    $fh = fopen($path, 'rb');
    fseek($fh, $start);
    $remaining = $end - $start + 1;
    while ($remaining > 0 && !feof($fh)) {
        $chunk = fread($fh, min(8192, $remaining));
        if ($chunk === false) break;
        echo $chunk;
        $remaining -= strlen($chunk);
    }
    fclose($fh);
}
