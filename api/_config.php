<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

define('ROOT_DIR', dirname(__DIR__));
define('DATA_DIR', ROOT_DIR . '/data');
define('MEDIA_DIR', ROOT_DIR . '/media');
define('SNAPSHOT_DIR', DATA_DIR . '/.snapshots');
define('ALLOWED_JSON_FILES', ['works', 'partners', 'site']);

$secretsPath = __DIR__ . '/_secrets.php';
$secrets = file_exists($secretsPath) ? require $secretsPath : [];

define('ADMIN_USERNAME', $secrets['admin_username'] ?? 'admin');
define('ADMIN_PASSWORD_HASH', $secrets['admin_password_hash'] ?? '');
define('CONTACT_TO_EMAIL', $secrets['contact_to_email'] ?? '');