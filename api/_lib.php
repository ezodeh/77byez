<?php
declare(strict_types=1);

header('X-Content-Type-Options: nosniff');

function json_response($data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_body(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ?: '', true);
    return is_array($data) ? $data : [];
}

function require_auth(): void {
    session_start();
    if (empty($_SESSION['admin_authenticated'])) {
        json_response(['error' => 'unauthorized'], 401);
    }
}

function read_json_file(string $path): array {
    if (!file_exists($path)) return [];
    $data = json_decode(file_get_contents($path) ?: '', true);
    return is_array($data) ? $data : [];
}

function atomic_write_json(string $path, array $data): bool {
    $dir = dirname($path);
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) return false;
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) return false;
    if (file_put_contents($tmp, $json, LOCK_EX) === false) return false;
    return rename($tmp, $path);
}

// Keeps the last $keep copies of a JSON file before it gets overwritten by a save.
function snapshot_file(string $path, string $snapshotDir, int $keep = 20): void {
    if (!file_exists($path)) return;
    if (!is_dir($snapshotDir)) mkdir($snapshotDir, 0775, true);
    $base = basename($path);
    copy($path, "$snapshotDir/$base." . date('Ymd-His') . '.snapshot.json');

    $files = glob("$snapshotDir/$base.*.snapshot.json") ?: [];
    usort($files, fn($a, $b) => filemtime($b) <=> filemtime($a));
    foreach (array_slice($files, $keep) as $old) {
        unlink($old);
    }
}
