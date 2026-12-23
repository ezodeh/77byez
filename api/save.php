<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

require_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'method_not_allowed'], 405);
}

$body = json_body();
$file = (string)($body['file'] ?? '');
$data = $body['data'] ?? null;

if (!in_array($file, ALLOWED_JSON_FILES, true)) {
    json_response(['error' => 'invalid_file'], 400);
}
if (!is_array($data)) {
    json_response(['error' => 'invalid_data'], 400);
}

$path = DATA_DIR . "/$file.json";
snapshot_file($path, SNAPSHOT_DIR);

if (!atomic_write_json($path, $data)) {
    json_response(['error' => 'write_failed'], 500);
}

json_response(['ok' => true]);
