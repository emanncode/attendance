<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\RateLimiter;
use App\Utils\ApiException;

function connectTestDatabase(): PDO
{
    $host = getenv('MYSQL_HOST');
    $port = getenv('MYSQL_PORT');
    $user = getenv('MYSQL_USER');
    $password = getenv('MYSQL_PASSWORD');
    if (!is_string($host) || !is_string($port) || !is_string($user) || !is_string($password)) {
        throw new RuntimeException('MySQL test service settings are required');
    }

    return new PDO(
        "mysql:host={$host};port={$port};dbname=attendance_db;charset=utf8mb4",
        $user,
        $password,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
}

if (($argv[1] ?? null) === '--worker') {
    $identifier = $argv[2] ?? '';
    if ($identifier === '') {
        throw new RuntimeException('Rate-limit worker identifier is required');
    }
    try {
        (new RateLimiter(connectTestDatabase()))->consumeAttempt('ci_concurrent', $identifier, 5, 60);
        echo "accepted\n";
    } catch (ApiException $exception) {
        if ($exception->getStatus() !== 429) {
            throw $exception;
        }
        echo "limited\n";
    }
    exit(0);
}

$identifier = 'ci-concurrent-' . bin2hex(random_bytes(8));
$workers = [];
for ($index = 0; $index < 12; $index++) {
    $process = proc_open(
        [PHP_BINARY, __FILE__, '--worker', $identifier],
        [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $pipes
    );
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start a rate-limit worker');
    }
    fclose($pipes[0]);
    $workers[] = [$process, $pipes[1], $pipes[2]];
}

$accepted = 0;
$limited = 0;
try {
    foreach ($workers as [$process, $stdout, $stderr]) {
        $result = trim(stream_get_contents($stdout));
        $error = trim(stream_get_contents($stderr));
        fclose($stdout);
        fclose($stderr);
        $exitCode = proc_close($process);
        if ($exitCode !== 0) {
            throw new RuntimeException('Rate-limit worker failed: ' . $error);
        }
        if ($result === 'accepted') {
            $accepted++;
        } elseif ($result === 'limited') {
            $limited++;
        } else {
            throw new RuntimeException('Rate-limit worker returned an invalid result: ' . json_encode($result) . '; ' . $error);
        }
    }

    if ($accepted !== 5 || $limited !== 7) {
        throw new RuntimeException("Concurrent cap mismatch: accepted={$accepted}, limited={$limited}");
    }
    echo "Concurrent rate-limit cap passed (5 accepted, 7 limited).\n";
} finally {
    (new RateLimiter(connectTestDatabase()))->clear('ci_concurrent', $identifier);
}
