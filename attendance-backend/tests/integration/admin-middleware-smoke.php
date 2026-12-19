<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AdminAuthService;
use App\Services\RateLimiter;

if (($argv[1] ?? '') === 'middleware') {
    register_shutdown_function(static function (): void {
        echo "\n__STATUS:" . (http_response_code() ?: 200);
    });
    $_SERVER['REQUEST_METHOD'] = getenv('TEST_MIDDLEWARE_METHOD') ?: 'GET';
    $token = getenv('TEST_MIDDLEWARE_TOKEN');
    if (is_string($token) && $token !== '') $_COOKIE['admin_session'] = $token;
    $csrf = getenv('TEST_MIDDLEWARE_CSRF');
    if (is_string($csrf) && $csrf !== '') $_SERVER['HTTP_X_CSRF_TOKEN'] = $csrf;
    require dirname(__DIR__, 2) . '/src/config/auth.php';
    $session = require_admin_session();
    http_response_code(200);
    echo json_encode(['admin_id' => $session['admin_id']], JSON_THROW_ON_ERROR);
    exit(0);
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
$username = 'ci-middleware-' . bin2hex(random_bytes(6));
$adminId = null;

/** @param array<string, string> $environment */
$invoke = static function (array $environment): array {
    $pipes = [];
    $process = proc_open([PHP_BINARY, __FILE__, 'middleware'], [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes, null, array_merge($_ENV, $environment));
    if (!is_resource($process)) throw new RuntimeException('Could not start middleware test process');
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $exit = proc_close($process);
    if ($exit !== 0 || preg_match('/\n__STATUS:(\d+)$/', (string) $stdout, $matches) !== 1) {
        throw new RuntimeException('Middleware process failed: ' . trim((string) $stderr . ' ' . (string) $stdout));
    }
    return [(int) $matches[1], substr((string) $stdout, 0, -strlen($matches[0]))];
};

try {
    $insert = $db->prepare('INSERT INTO admin_users (username, password) VALUES (:username, :password)');
    $insert->execute([':username' => $username, ':password' => password_hash('unused', PASSWORD_DEFAULT)]);
    $adminId = (int) $db->lastInsertId();
    $auth = new AdminAuthService($db, new RateLimiter($db));
    $login = $auth->login($username, 'unused', '203.0.113.99', 'middleware-test');
    $base = [
        'GITHUB_ACTIONS' => 'true',
        'MYSQL_HOST' => $host,
        'MYSQL_PORT' => $port,
        'MYSQL_USER' => $user,
        'MYSQL_PASSWORD' => $password,
        'DB_HOST' => $host,
        'DB_PORT' => $port,
        'DB_NAME' => 'attendance_db',
        'DB_USER' => $user,
        'DB_PASS' => $password,
        'DB_TIMEZONE' => '+01:00',
        'APP_ENV' => 'testing',
        'TEST_MIDDLEWARE_TOKEN' => $login['token'],
    ];
    $cases = [
        ['GET permits a valid session without a CSRF header', ['TEST_MIDDLEWARE_METHOD' => 'GET'], 200],
        ['POST rejects a missing CSRF header', ['TEST_MIDDLEWARE_METHOD' => 'POST'], 403],
        ['POST rejects an incorrect CSRF header', ['TEST_MIDDLEWARE_METHOD' => 'POST', 'TEST_MIDDLEWARE_CSRF' => 'incorrect'], 403],
        ['POST accepts the session CSRF token', ['TEST_MIDDLEWARE_METHOD' => 'POST', 'TEST_MIDDLEWARE_CSRF' => $login['csrf_token']], 200],
        ['missing session cookie is unauthorized', ['TEST_MIDDLEWARE_METHOD' => 'POST', 'TEST_MIDDLEWARE_TOKEN' => '', 'TEST_MIDDLEWARE_CSRF' => $login['csrf_token']], 401],
    ];
    foreach ($cases as [$label, $overrides, $expected]) {
        [$status] = $invoke(array_merge($base, $overrides));
        if ($status !== $expected) throw new RuntimeException("{$label}: expected {$expected}, got {$status}");
    }
    echo "Administrator route middleware session and CSRF checks passed.\n";
} finally {
    if ($adminId !== null) {
        $deleteSessions = $db->prepare('DELETE FROM admin_sessions WHERE admin_id = :admin_id');
        $deleteSessions->execute([':admin_id' => $adminId]);
        $deleteAdmin = $db->prepare('DELETE FROM admin_users WHERE id = :id');
        $deleteAdmin->execute([':id' => $adminId]);
    }
    $deleteRate = $db->prepare('DELETE FROM rate_limits WHERE identifier_hash = :hash');
    $deleteRate->execute([':hash' => hash('sha256', '203.0.113.99')]);
    $deleteRate->execute([':hash' => hash('sha256', strtolower($username))]);
}
