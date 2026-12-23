<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'method_not_allowed'], 405);
}
if (empty($_FILES['file'])) {
    json_response(['error' => 'no_file'], 400);
}

$workId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($_POST['workId'] ?? ''));
if ($workId === '') {
    json_response(['error' => 'invalid_work_id'], 400);
}

$file = $_FILES['file'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    json_response(['error' => 'upload_error'], 400);
}

$maxBytes = 20 * 1024 * 1024;
if ($file['size'] > $maxBytes) {
    json_response(['error' => 'file_too_large'], 400);
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']);

$allowedExt = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
    'image/svg+xml' => 'svg',
    'video/mp4' => 'mp4',
    'video/webm' => 'webm',
];

if (!isset($allowedExt[$mime])) {
    json_response(['error' => 'unsupported_type', 'mime' => $mime], 400);
}

$destDir = MEDIA_DIR . "/$workId";
if (!is_dir($destDir) && !mkdir($destDir, 0775, true) && !is_dir($destDir)) {
    json_response(['error' => 'mkdir_failed'], 500);
}

$basename = bin2hex(random_bytes(6)) . '.' . $allowedExt[$mime];
$destPath = "$destDir/$basename";
$isCompressibleImage = str_starts_with($mime, 'image/') && $mime !== 'image/gif' && $mime !== 'image/svg+xml' && extension_loaded('gd');

if ($isCompressibleImage) {
    $result = compress_and_save_image($file['tmp_name'], $mime, $destDir);
    if ($result === null) {
        if (!move_uploaded_file($file['tmp_name'], $destPath)) {
            json_response(['error' => 'save_failed'], 500);
        }
        $basename = basename($destPath);
    } else {
        $basename = $result;
    }
} elseif (!move_uploaded_file($file['tmp_name'], $destPath)) {
    json_response(['error' => 'save_failed'], 500);
}

json_response(['ok' => true, 'path' => "/media/$workId/$basename"]);

// Downscales to a max dimension and re-encodes as WebP; returns the new basename,
// or null to signal the caller should fall back to saving the original untouched.
function compress_and_save_image(string $tmpPath, string $mime, string $destDir): ?string {
    $image = match ($mime) {
        'image/jpeg' => @imagecreatefromjpeg($tmpPath),
        'image/png' => @imagecreatefrompng($tmpPath),
        'image/webp' => @imagecreatefromwebp($tmpPath),
        default => false,
    };
    if ($image === false) return null;

    $maxDim = 1600;
    $w = imagesx($image);
    $h = imagesy($image);
    if ($w > $maxDim || $h > $maxDim) {
        $scale = min($maxDim / $w, $maxDim / $h);
        $nw = max(1, (int)round($w * $scale));
        $nh = max(1, (int)round($h * $scale));
        $resized = imagecreatetruecolor($nw, $nh);
        imagealphablending($resized, false);
        imagesavealpha($resized, true);
        imagecopyresampled($resized, $image, 0, 0, 0, 0, $nw, $nh, $w, $h);
        imagedestroy($image);
        $image = $resized;
    }

    if (!function_exists('imagewebp')) {
        imagedestroy($image);
        return null;
    }

    $basename = bin2hex(random_bytes(6)) . '.webp';
    $ok = imagewebp($image, "$destDir/$basename", 82);
    imagedestroy($image);
    return $ok ? $basename : null;
}
