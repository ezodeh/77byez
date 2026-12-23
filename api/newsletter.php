<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'method_not_allowed'], 405);
}

$body = json_body();

// Honeypot: same convention as contact.php — real visitors never fill this.
if (!empty($body['company'])) {
    json_response(['ok' => true]);
}

$email = trim((string)($body['email'] ?? ''));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(['error' => 'invalid_input'], 400);
}

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateFile = __DIR__ . '/.newsletter_rate.json';
$now = time();
$log = read_json_file($rateFile);
$log = array_values(array_filter($log, fn($e) => ($e['time'] ?? 0) > $now - 3600));
$recentFromIp = count(array_filter($log, fn($e) => ($e['ip'] ?? '') === $ip));

if ($recentFromIp >= 5) {
    json_response(['error' => 'rate_limited'], 429);
}

$log[] = ['ip' => $ip, 'time' => $now];
atomic_write_json($rateFile, $log);

// Subscribers accumulate here (not the rate-limit file above, which only ever keeps the
// last hour) — DATA_DIR so it's a plain, admin-reachable file next to works.json/site.json,
// not something buried in api/. No admin screen reads it yet; it's a place to export
// or wire up to a real mailing list provider from, whenever needed.
$listFile = DATA_DIR . '/newsletter.json';
$subscribers = read_json_file($listFile);
if (!in_array($email, array_column($subscribers, 'email'), true)) {
    $subscribers[] = ['email' => $email, 'time' => $now];
    atomic_write_json($listFile, $subscribers);
}

json_response(['ok' => true]);
