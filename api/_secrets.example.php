<?php
// Copy this file to _secrets.php (same folder, already gitignored) and replace the
// hash below with your own. Generate one with:
//   php -r "echo password_hash('YOUR-NEW-PASSWORD', PASSWORD_BCRYPT), PHP_EOL;"
return [
    'admin_username' => 'admin',
    'admin_password_hash' => '$2y$10$REPLACE.WITH.YOUR.OWN.BCRYPT.HASH.....................',
    'contact_to_email' => 'you@example.com',
];
