<?php
// AniVault account and sync service. Needs PHP 7.4+ and MySQL. Settings are in config.php.
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(array $j, int $status = 200): void { http_response_code($status); echo json_encode($j, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $text, int $status = 400): void { out(['error' => $text], $status); }

set_exception_handler(function (Throwable $e): void { error_log('AniVault: ' . $e->getMessage()); fail('The AniVault server had a problem. Try again later.', 500); });

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['ok' => true, 'service' => 'AniVault']);
// Other websites cannot send this type without permission, which they never get
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) fail('Send JSON.', 415);
$raw = file_get_contents('php://input', false, null, 0, 6000001);
if (strlen($raw) > 6000000) fail('This library is too large to sync.', 413);
$in = json_decode($raw, true);
if (!is_array($in)) fail('Send JSON.');
$str = function (string $k) use ($in): string { return isset($in[$k]) && is_string($in[$k]) ? $in[$k] : ''; };

$c = require __DIR__ . '/config.php';
$db = new PDO("mysql:host={$c['host']};port=" . ($c['port'] ?? 3306) . ";dbname={$c['name']};charset=utf8mb4", $c['user'], $c['password'],
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$q = function (string $sql, array $p = []) use ($db): PDOStatement { $s = $db->prepare($sql); $s->execute($p); return $s; };

// First request ever: make the tables
if (!$q("SHOW TABLES LIKE 'av_attempts'")->fetch()) {
    $o = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $db->exec("CREATE TABLE IF NOT EXISTS av_users (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE, name VARCHAR(60) NOT NULL, password VARCHAR(255) NOT NULL, created_at INT UNSIGNED NOT NULL) $o");
    $db->exec("CREATE TABLE IF NOT EXISTS av_sessions (token CHAR(64) PRIMARY KEY, user_id INT UNSIGNED NOT NULL, used_at INT UNSIGNED NOT NULL, INDEX (user_id)) $o");
    $db->exec("CREATE TABLE IF NOT EXISTS av_libraries (user_id INT UNSIGNED PRIMARY KEY, rev INT UNSIGNED NOT NULL DEFAULT 0, data MEDIUMTEXT NOT NULL, updated_at INT UNSIGNED NOT NULL) $o");
    $db->exec("CREATE TABLE IF NOT EXISTS av_attempts (who CHAR(64) NOT NULL, at INT UNSIGNED NOT NULL, INDEX (who, at)) $o");
}

$now = time();
$ip = hash('sha256', 'ip' . ($_SERVER['REMOTE_ADDR'] ?? ''));
$limit = function (string $who, int $max, int $seconds) use ($q, $now): void {
    if ((int) $q('SELECT COUNT(*) n FROM av_attempts WHERE who = ? AND at > ?', [$who, $now - $seconds])->fetch()['n'] >= $max) fail('Too many tries. Wait 15 minutes and try again.', 429);
};
$note = function (string $who) use ($q, $now): void {
    $q('INSERT INTO av_attempts (who, at) VALUES (?, ?)', [$who, $now]);
    if (random_int(1, 20) === 1) $q('DELETE FROM av_attempts WHERE at < ?', [$now - 7200]);
};
$session = function (array $u) use ($q, $now): void {
    $token = bin2hex(random_bytes(32)); // only its hash is stored
    $q('INSERT INTO av_sessions (token, user_id, used_at) VALUES (?, ?, ?)', [hash('sha256', $token), $u['id'], $now]);
    $q('DELETE FROM av_sessions WHERE used_at < ?', [$now - 180 * 86400]);
    out(['token' => $token, 'name' => $u['name'], 'email' => $u['email']]);
};

$action = $_GET['a'] ?? '';
$email = strtolower(trim($str('email')));
$password = $str('password');

if ($action === 'signup') {
    $name = trim($str('name'));
    if ($name === '' || strlen($name) > 180 || preg_match_all('/./us', $name) > 60) fail('Enter a name of up to 60 letters.');
    if (strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Check the email address.');
    if (strlen($password) < 8) fail('Use at least 8 characters for the password.');
    if (strlen($password) > 72) fail('Use at most 72 characters for the password.');
    $limit('s' . substr($ip, 1), 10, 3600);
    $note('s' . substr($ip, 1));
    try { $q('INSERT INTO av_users (email, name, password, created_at) VALUES (?, ?, ?, ?)', [$email, $name, password_hash($password, PASSWORD_DEFAULT), $now]); }
    catch (PDOException $e) { if ($e->getCode() === '23000') fail('This email already has an account. Sign in instead.', 409); throw $e; }
    $id = (int) $db->lastInsertId();
    $q("INSERT INTO av_libraries (user_id, rev, data, updated_at) VALUES (?, 0, '', ?)", [$id, $now]);
    $session(['id' => $id, 'name' => $name, 'email' => $email]);
}

if ($action === 'login') {
    $who = hash('sha256', 'mail' . $email);
    $limit($who, 10, 900);
    $limit($ip, 30, 900);
    $u = $q('SELECT * FROM av_users WHERE email = ?', [$email])->fetch();
    // Check a password even for unknown emails, so both answers take equally long
    $right = password_verify($password, $u ? $u['password'] : '$2y$10$abcdefghijklmnopqrstuuWq5V1v5hT1nJ0e7yq1b1o8m3i6n3l8K');
    if (!$u || !$right) { $note($who); $note($ip); fail('The email or password is wrong.', 403); }
    $session($u);
}

// Everything below needs a signed-in person
$token = hash('sha256', $str('token'));
$u = $q('SELECT u.*, s.used_at FROM av_sessions s JOIN av_users u ON u.id = s.user_id WHERE s.token = ?', [$token])->fetch();
if (!$u) fail('Sign in again.', 401);
if ($now - $u['used_at'] > 86400) $q('UPDATE av_sessions SET used_at = ? WHERE token = ?', [$now, $token]);

if ($action === 'pull') {
    $l = $q('SELECT rev, data FROM av_libraries WHERE user_id = ?', [$u['id']])->fetch();
    out(['rev' => (int) $l['rev'], 'data' => $l['data']]);
}
if ($action === 'push') {
    $data = $str('data'); $d = json_decode($data, true);
    if (!is_array($d) || !isset($d['entries'], $d['lists'])) fail('That is not a library.');
    $rev = (int) ($in['rev'] ?? -1);
    // Saves only when no other device saved in between
    if (!$q('UPDATE av_libraries SET data = ?, rev = rev + 1, updated_at = ? WHERE user_id = ? AND rev = ?', [$data, $now, $u['id'], $rev])->rowCount()) fail('Another device saved first.', 409);
    out(['rev' => $rev + 1]);
}
if ($action === 'logout') { $q('DELETE FROM av_sessions WHERE token = ?', [$token]); out(['ok' => true]); }
if ($action === 'delete') {
    $who = hash('sha256', 'mail' . $u['email']);
    $limit($who, 10, 900);
    if (!password_verify($password, $u['password'])) { $note($who); fail('The password is wrong.', 403); }
    foreach (['av_sessions' => 'user_id', 'av_libraries' => 'user_id', 'av_users' => 'id'] as $t => $col) $q("DELETE FROM $t WHERE $col = ?", [$u['id']]);
    out(['ok' => true]);
}
fail('Unknown request.', 404);
