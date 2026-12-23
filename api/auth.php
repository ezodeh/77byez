<?php
declare(strict_types=1);
require __DIR__ . '/_config.php';
require __DIR__ . '/_lib.php';

session_start();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    json_response(['authenticated' => !empty($_SESSION['admin_authenticated'])]);
}

if ($method !== 'POST') {
    json_response(['error' => 'method_not_allowed'], 405);
}

$body = json_body();

if (($body['action'] ?? 'login') === 'logout') {
    $_SESSION = [];
    session_destroy();
    json_response(['ok' => true]);
}

if (!ADMIN_PASSWORD_HASH) {
    json_response(['error' => 'admin_not_configured'], 503);
}

$username = (string)($body['username'] ?? '');
$password = (string)($body['password'] ?? '');
if ($username === '' || $password === '' || !hash_equals(ADMIN_USERNAME, $username) || !password_verify($password, ADMIN_PASSWORD_HASH)) {
    usleep(400000); // throttle brute-force guesses
    json_response(['error' => 'invalid_credentials'], 401);
}

session_regenerate_id(true);
$_SESSION['admin_authenticated'] = true;
json_response(['ok' => true]);
