<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\RateLimiter;
use App\Utils\ApiException;
use App\Utils\Clock;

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
$limiter = new RateLimiter($db);
$identifier = 'ci-rate-limit-' . bin2hex(random_bytes(8));

for ($attempt = 0; $attempt < 3; $attempt++) {
    $limiter->consumeAttempt('ci_test', $identifier, 3, 60);
}

try {
    $limiter->consumeAttempt('ci_test', $identifier, 3, 60);
    throw new RuntimeException('Rate limiter accepted an attempt beyond the configured limit');
} catch (ApiException $exception) {
    if ($exception->getStatus() !== 429 || !isset($exception->getHeaders()['Retry-After'])) {
        throw new RuntimeException('Rate limiter returned an incomplete 429 response');
    }
}

$identifierHash = hash('sha256', $identifier);
$expire = $db->prepare(
    'UPDATE rate_limits SET window_started_at = :expired WHERE scope = :scope AND identifier_hash = :identifier_hash'
);
$expire->execute([
    ':expired' => Clock::now()->modify('-2 minutes')->format('Y-m-d H:i:s'),
    ':scope' => 'ci_test',
    ':identifier_hash' => $identifierHash,
]);
$limiter->consumeAttempt('ci_test', $identifier, 3, 60);

$check = $db->prepare('SELECT attempts FROM rate_limits WHERE scope = :scope AND identifier_hash = :identifier_hash');
$check->execute([':scope' => 'ci_test', ':identifier_hash' => $identifierHash]);
if ((int) $check->fetchColumn() !== 1) {
    throw new RuntimeException('Expired fixed window did not reset its attempt count');
}

$limiter->clear('ci_test', $identifier);
echo "Rate limit cap, retry response, and fixed-window reset checks passed.\n";
