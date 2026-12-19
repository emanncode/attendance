<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AttendanceService;
use App\Services\DisabledNotificationGateway;

function test_db(): PDO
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

if (($argv[1] ?? '') === 'worker') {
    try {
        putenv('APP_ENV=testing');
        putenv('EMAIL_DELIVERY_ENABLED=false');
        putenv('GEOFENCE_ENABLED=false');
        putenv('ATTENDANCE_PIN_MAX_ATTEMPTS=20');
        putenv('ATTENDANCE_PIN_IP_MAX_ATTEMPTS=20');
        putenv('ATTENDANCE_PIN_WINDOW_SECONDS=900');
        putenv('GEOLOCATION_MAX_AGE_SECONDS=300');
        putenv('TEST_NOW=2026-07-15 09:00:00');
        [$employeeId, $pin, $clientIp] = array_slice($argv, 2, 3);
        $service = AttendanceService::fromEnvironment(test_db(), new DisabledNotificationGateway());
        $service->checkIn([
            'employee_id' => (int) $employeeId,
            'pin' => $pin,
            'latitude' => 6.5244,
            'longitude' => 3.3792,
            'accuracy_m' => 10,
            'captured_at' => '2026-07-15T09:00:00+01:00',
        ], $clientIp);
        echo "201\n";
    } catch (App\Utils\ApiException $error) {
        echo $error->getStatus() . "\n";
    }
    exit(0);
}

$db = test_db();
$suffix = bin2hex(random_bytes(6));
$employeeName = "CI Concurrent {$suffix}";
$pin = '123456';
$employeeId = null;
$rateIdentifiers = [];
$processes = [];

try {
    putenv('APP_ENV=testing');
    $insert = $db->prepare(
        'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
         VALUES (:name, :designation, NULL, :pin_hash, 1)'
    );
    $insert->execute([
        ':name' => $employeeName,
        ':designation' => 'Concurrency Test',
        ':pin_hash' => password_hash($pin, PASSWORD_DEFAULT),
    ]);
    $employeeId = (int) $db->lastInsertId();

    for ($index = 0; $index < 8; $index++) {
        $ip = '198.51.100.' . ($index + 10);
        $rateIdentifiers[] = 'employee:' . $employeeId;
        $rateIdentifiers[] = $ip;
        $pipes = [];
        $command = [PHP_BINARY, __FILE__, 'worker', (string) $employeeId, $pin, $ip];
        $process = proc_open($command, [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes);
        if (!is_resource($process)) throw new RuntimeException('Could not start attendance worker');
        fclose($pipes[0]);
        $processes[] = [$process, $pipes];
    }

    $statuses = [];
    foreach ($processes as [$process, $pipes]) {
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exit = proc_close($process);
        if ($exit !== 0 || trim($stdout) === '') {
            throw new RuntimeException('Concurrent worker failed: ' . trim((string) $stderr));
        }
        $statuses[] = (int) trim($stdout);
    }

    sort($statuses);
    if ($statuses !== [201, 409, 409, 409, 409, 409, 409, 409]) {
        throw new RuntimeException('Concurrent check-in did not allow exactly one attendance record');
    }
    $count = $db->prepare('SELECT COUNT(*) FROM attendance WHERE employee_id = :employee_id AND date = :date');
    $count->execute([':employee_id' => $employeeId, ':date' => '2026-07-15']);
    if ((int) $count->fetchColumn() !== 1) {
        throw new RuntimeException('Concurrent check-in created other than one database record');
    }
    echo "Eight concurrent check-ins produced one accepted attendance record and seven conflicts.\n";
} finally {
    foreach ($processes as [$process, $pipes]) {
        if (is_resource($process)) {
            foreach ([1, 2] as $pipeIndex) if (isset($pipes[$pipeIndex]) && is_resource($pipes[$pipeIndex])) fclose($pipes[$pipeIndex]);
            proc_terminate($process);
            proc_close($process);
        }
    }
    if ($employeeId !== null) {
        $deleteAttendance = $db->prepare('DELETE FROM attendance WHERE employee_id = :id');
        $deleteAttendance->execute([':id' => $employeeId]);
        $deleteEmployee = $db->prepare('DELETE FROM employees WHERE id = :id');
        $deleteEmployee->execute([':id' => $employeeId]);
    }
    foreach (array_unique($rateIdentifiers) as $identifier) {
        $deleteRate = $db->prepare('DELETE FROM rate_limits WHERE identifier_hash = :hash');
        $deleteRate->execute([':hash' => hash('sha256', $identifier)]);
    }
}
