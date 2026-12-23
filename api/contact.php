<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'method_not_allowed'], 405);
}

$body = json_body();

// Honeypot: real visitors never fill this (hidden via CSS); bots that fill every
// field trip it. Report success without sending anything, so bots see no signal.
if (!empty($body['company'])) {
    json_response(['ok' => true]);
}

$name = trim((string)($body['name'] ?? ''));
$email = trim((string)($body['email'] ?? ''));
$message = trim((string)($body['message'] ?? ''));

if ($name === '' || $message === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(['error' => 'invalid_input'], 400);
}
if (mb_strlen($name) > 200 || mb_strlen($message) > 5000) {
    json_response(['error' => 'input_too_long'], 400);
}

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateFile = __DIR__ . '/.contact_rate.json';
$now = time();
$log = read_json_file($rateFile);
$log = array_values(array_filter($log, fn($e) => ($e['time'] ?? 0) > $now - 3600));
$recentFromIp = count(array_filter($log, fn($e) => ($e['ip'] ?? '') === $ip));

if ($recentFromIp >= 5) {
    json_response(['error' => 'rate_limited'], 429);
}

$log[] = ['ip' => $ip, 'time' => $now];
atomic_write_json($rateFile, $log);

if (!CONTACT_TO_EMAIL) {
    json_response(['error' => 'not_configured'], 503);
}

$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$subject = '77 Creatives — New message from ' . $name;
$bodyText = "Name: $name\nEmail: $email\n\n$message";
$headers = "From: no-reply@$host\r\nReply-To: $email\r\n";

$sent = @mail(CONTACT_TO_EMAIL, $subject, $bodyText, $headers);

json_response(['ok' => (bool)$sent]);
