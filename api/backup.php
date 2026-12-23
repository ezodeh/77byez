<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

require_auth();

function list_snapshots(): array {
    $out = [];
    foreach (ALLOWED_JSON_FILES as $f) {
        $files = glob(SNAPSHOT_DIR . "/$f.json.*.snapshot.json") ?: [];
        usort($files, fn($a, $b) => filemtime($b) <=> filemtime($a));
        $out[$f] = array_map(fn($p) => ['name' => basename($p), 'time' => filemtime($p)], $files);
    }
    return $out;
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $file = $_GET['file'] ?? null;
    $snapshot = $_GET['snapshot'] ?? null;

    if ($file && $snapshot) {
        if (!in_array($file, ALLOWED_JSON_FILES, true)) json_response(['error' => 'invalid_file'], 400);
        $safe = basename((string)$snapshot);
        $path = SNAPSHOT_DIR . "/$safe";
        if (!str_starts_with($safe, "$file.json.") || !file_exists($path)) json_response(['error' => 'not_found'], 404);
        header('Content-Type: application/json');
        header('Content-Disposition: attachment; filename="' . $safe . '"');
        readfile($path);
        exit;
    }

    json_response(['snapshots' => list_snapshots()]);
}

if ($method === 'POST') {
    $body = json_body();
    $file = (string)($body['file'] ?? '');
    if (!in_array($file, ALLOWED_JSON_FILES, true)) json_response(['error' => 'invalid_file'], 400);

    if (($body['action'] ?? '') === 'restore') {
        $safe = basename((string)($body['snapshot'] ?? ''));
        $path = SNAPSHOT_DIR . "/$safe";
        if (!str_starts_with($safe, "$file.json.") || !file_exists($path)) {
            json_response(['error' => 'not_found'], 404);
        }
        $data = read_json_file($path);
        $live = DATA_DIR . "/$file.json";
        snapshot_file($live, SNAPSHOT_DIR); // safety net: snapshot current state before overwriting it
        if (!atomic_write_json($live, $data)) json_response(['error' => 'write_failed'], 500);
        json_response(['ok' => true]);
    }

    json_response(['error' => 'unknown_action'], 400);
}

json_response(['error' => 'method_not_allowed'], 405);
