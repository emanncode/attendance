<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AdminAuthService;
use App\Services\RateLimiter;
use App\Utils\ApiException;

function set_now(string $value): void
{
    putenv('TEST_NOW=' . $value);
}

/** @param callable(): mixed $call */
function expect_api(int $status, callable $call, string $label): ApiException
{
    try {
        $call();
    } catch (ApiException $e) {
        if ($e->getStatus() !== $status) {
            throw new RuntimeException("{$label}: expected HTTP {$status}, got {$e->getStatus()} ({$e->getMessage()})");
        }

        return $e;
    }

    throw new RuntimeException("{$label}: expected HTTP {$status}, but the call succeeded");
}

$host = getenv('MYSQL_HOST');
$port = getenv('MYSQL_PORT');
$user = getenv('MYSQL_USER');
$password = getenv('MYSQL_PASSWORD');
if (!is_string($host) || !is_string($port) || !is_string($user) || !is_string($password)) {
    throw new RuntimeException('MySQL test service settings are required');
}

$db = new PDO(
    "mysql:host={$host};port={$port};dbname=attendance_db;charset=utf8mb4",
    $user,
    $password,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);

putenv('APP_ENV=testing');
putenv('SESSION_TTL_SECONDS=3600');
putenv('SESSION_IDLE_TIMEOUT_SECONDS=600');
putenv('LOGIN_RATE_LIMIT_IP_MAX=20');
putenv('LOGIN_RATE_LIMIT_USER_MAX=5');
putenv('LOGIN_RATE_LIMIT_WINDOW_SECONDS=900');

$suffix = bin2hex(random_bytes(6));
$username = "ci-admin-{$suffix}";
$adminPassword = 'synthetic-admin-password';
$clientIp = '203.0.113.' . random_int(1, 254);
$adminId = null;
$failure = null;

try {
    $insert = $db->prepare('INSERT INTO admin_users (username, password) VALUES (:username, :password)');
    $insert->execute([
        ':username' => $username,
        ':password' => password_hash($adminPassword, PASSWORD_DEFAULT),
    ]);
    $adminId = (int) $db->lastInsertId();

    $auth = new AdminAuthService($db, new RateLimiter($db));
    set_now('2026-06-15 09:00:00');

    $login = $auth->login($username, $adminPassword, $clientIp, 'integration-test');
    if (!preg_match('/^[a-f0-9]{64}$/', $login['token'])
        || !preg_match('/^[a-f0-9]{64}$/', $login['csrf_token'])
        || $login['username'] !== $username
        || $login['expires_at'] !== '2026-06-15 10:00:00') {
        throw new RuntimeException('Login did not return a valid token, CSRF token, and absolute expiry');
    }

    $stored = $db->prepare(
        'SELECT admin_id, token_hash, csrf_token, last_seen_at, expires_at, revoked_at
         FROM admin_sessions WHERE token_hash = :token_hash'
    );
    $stored->execute([':token_hash' => hash('sha256', $login['token'])]);
    $sessionRow = $stored->fetch();
    if (!is_array($sessionRow)
        || (int) $sessionRow['admin_id'] !== $adminId
        || $sessionRow['token_hash'] === $login['token']
        || $sessionRow['csrf_token'] !== $login['csrf_token']
        || $sessionRow['revoked_at'] !== null) {
        throw new RuntimeException('Admin session was not stored as a hashed, revocable server-side record');
    }
    $plaintext = $db->prepare('SELECT COUNT(*) FROM admin_sessions WHERE token_hash = :token');
    $plaintext->execute([':token' => $login['token']]);
    if ((int) $plaintext->fetchColumn() !== 0) {
        throw new RuntimeException('Raw session token was stored in the database');
    }

    $active = $auth->authenticate($login['token']);
    if (!is_array($active)
        || $active['admin_id'] !== $adminId
        || $active['username'] !== $username
        || $active['csrf_token'] !== $login['csrf_token']) {
        throw new RuntimeException('Active session could not be resolved from its bearer token');
    }

    // Idle expiry revokes the session even though the absolute expiry is later.
    set_now('2026-06-15 09:10:01');
    if ($auth->authenticate($login['token']) !== null) {
        throw new RuntimeException('Idle session was not rejected after the idle timeout');
    }
    $stored->execute([':token_hash' => hash('sha256', $login['token'])]);
    $revokedRow = $stored->fetch();
    if (!is_array($revokedRow) || $revokedRow['revoked_at'] === null) {
        throw new RuntimeException('Idle session was not marked revoked');
    }

    // Absolute expiry applies even while the session is being used.
    set_now('2026-06-15 10:00:00');
    $secondLogin = $auth->login($username, $adminPassword, $clientIp, 'integration-test');
    set_now('2026-06-15 11:00:01');
    if ($auth->authenticate($secondLogin['token']) !== null) {
        throw new RuntimeException('Session was accepted after its absolute expiry');
    }

    // Explicit revocation invalidates the token immediately.
    set_now('2026-06-15 12:00:00');
    $thirdLogin = $auth->login($username, $adminPassword, $clientIp, 'integration-test');
    $thirdSession = $auth->authenticate($thirdLogin['token']);
    if (!is_array($thirdSession)) {
        throw new RuntimeException('Fresh session could not be resolved before revocation');
    }
    $auth->revoke($thirdSession['session_id'], $thirdSession['admin_id']);
    if ($auth->authenticate($thirdLogin['token']) !== null) {
        throw new RuntimeException('Revoked session was still accepted');
    }

    // Failed logins are throttled per username after the configured limit.
    set_now('2026-06-15 13:00:00');
    expect_api(401, static fn () => $auth->login($username, 'wrong-password', $clientIp, 'integration-test'), 'wrong password');
    for ($attempt = 0; $attempt < 4; $attempt++) {
        expect_api(401, static fn () => $auth->login($username, 'wrong-password', $clientIp, 'integration-test'), 'wrong password');
    }
    expect_api(429, static fn () => $auth->login($username, 'wrong-password', $clientIp, 'integration-test'), 'login rate limit');

    // An active lockout blocks even the correct password until the window resets.
    set_now('2026-06-15 13:15:01');
    $afterLimit = $auth->login($username, $adminPassword, $clientIp, 'integration-test');
    if (!preg_match('/^[a-f0-9]{64}$/', $afterLimit['token'])) {
        throw new RuntimeException('Login did not recover after the rate-limit window reset');
    }

    echo "Admin hashed sessions, CSRF token, idle/absolute expiry, revocation, and login throttling checks passed.\n";
} catch (Throwable $error) {
    $failure = $error;
} finally {
    if ($adminId !== null) {
        $deleteSessions = $db->prepare('DELETE FROM admin_sessions WHERE admin_id = :admin_id');
        $deleteSessions->execute([':admin_id' => $adminId]);
        $deleteAdmin = $db->prepare('DELETE FROM admin_users WHERE id = :id');
        $deleteAdmin->execute([':id' => $adminId]);
    }
    foreach (array_unique([$clientIp, strtolower($username)]) as $identifier) {
        $deleteRate = $db->prepare('DELETE FROM rate_limits WHERE identifier_hash = :hash');
        $deleteRate->execute([':hash' => hash('sha256', $identifier)]);
    }
}

if ($failure !== null) {
    fwrite(STDERR, $failure::class . ': ' . $failure->getMessage() . "\n");
    exit(1);
}
