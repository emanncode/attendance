<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AttendanceService;
use App\Services\EmployeeService;
use App\Services\NotificationGateway;
use App\Utils\ApiException;

final class RecordingGateway implements NotificationGateway
{
    /** @var list<array<string, mixed>> */
    public array $checkIns = [];
    /** @var list<array<string, mixed>> */
    public array $checkOuts = [];

    public function sendCheckIn(string $employeeName, string $designation, string $checkInTime, ?string $employeeEmail): bool
    {
        $this->checkIns[] = [
            'employee_name' => $employeeName,
            'designation' => $designation,
            'check_in_time' => $checkInTime,
            'employee_email' => $employeeEmail,
        ];

        return true;
    }

    public function sendCheckOut(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail
    ): bool {
        $this->checkOuts[] = [
            'employee_name' => $employeeName,
            'check_in_time' => $checkInTime,
            'check_out_time' => $checkOutTime,
            'duration' => $duration,
            'employee_email' => $employeeEmail,
        ];

        return true;
    }

    public function sendDailySummary(string $date, int $total, int $onTime, int $late): bool
    {
        return true;
    }
}

final class ThrowingGateway implements NotificationGateway
{
    public function sendCheckIn(string $employeeName, string $designation, string $checkInTime, ?string $employeeEmail): bool
    {
        throw new RuntimeException('Simulated SMTP outage during check-in');
    }

    public function sendCheckOut(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail
    ): bool {
        throw new RuntimeException('Simulated SMTP outage during check-out');
    }

    public function sendDailySummary(string $date, int $total, int $onTime, int $late): bool
    {
        throw new RuntimeException('Simulated SMTP outage during summary');
    }
}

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

/**
 * @return array{employee_id: int, pin: string, latitude: float, longitude: float, accuracy_m: float, captured_at: string}
 */
function payload(int $employeeId, string $pin, float $latitude, float $longitude, string $capturedAt): array
{
    return [
        'employee_id' => $employeeId,
        'pin' => $pin,
        'latitude' => $latitude,
        'longitude' => $longitude,
        'accuracy_m' => 12.5,
        'captured_at' => $capturedAt,
    ];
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
putenv('EMAIL_DELIVERY_ENABLED=false');
putenv('GEOFENCE_ENABLED=false');
putenv('ATTENDANCE_PIN_MAX_ATTEMPTS=5');
putenv('ATTENDANCE_PIN_IP_MAX_ATTEMPTS=100');
putenv('ATTENDANCE_PIN_WINDOW_SECONDS=900');
putenv('GEOLOCATION_MAX_AGE_SECONDS=300');
putenv('GEOLOCATION_MAX_FUTURE_SECONDS=60');

$suffix = bin2hex(random_bytes(6));
$clientIp = '198.51.100.' . random_int(1, 254);
$employeeIds = [];
$pin = '001234';
$adminId = null;

/** @var list<string> $rateIdentifiers */
$rateIdentifiers = [$clientIp];
$failure = null;

try {
    $insertAdmin = $db->prepare('INSERT INTO admin_users (username, password) VALUES (:username, :password)');
    $insertAdmin->execute([':username' => "ci-flow-{$suffix}", ':password' => 'integration-test-only']);
    $adminId = (int) $db->lastInsertId();
    $employees = new EmployeeService($db);

    $first = $employees->add([
        'employee_name' => "CI Flow A {$suffix}",
        'designation' => 'Engineer',
        'email' => "ci-flow-a-{$suffix}@example.test",
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $first['id'];

    $gateway = new RecordingGateway();
    $service = AttendanceService::fromEnvironment($db, $gateway);
    set_now('2026-06-15 09:00:00');

    expect_api(
        401,
        static fn () => $service->checkIn(
            payload($first['id'], '999999', 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
            $clientIp
        ),
        'wrong PIN'
    );

    $checkIn = $service->checkIn(
        payload($first['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
        $clientIp
    );
    if ($checkIn['employee_id'] !== $first['id'] || $checkIn['email_sent'] !== true || $checkIn['id'] <= 0) {
        throw new RuntimeException('Valid check-in did not return the expected record and delivery status');
    }
    if (count($gateway->checkIns) !== 1
        || $gateway->checkIns[0]['employee_email'] !== "ci-flow-a-{$suffix}@example.test") {
        throw new RuntimeException('Check-in notification was not sent to the employee address');
    }

    $row = $db->prepare(
        'SELECT employee_id, date, check_in_time, check_out_time, check_in_lat, check_in_lng
         FROM attendance WHERE id = :id'
    );
    $row->execute([':id' => $checkIn['id']]);
    $stored = $row->fetch();
    if (!is_array($stored)
        || (int) $stored['employee_id'] !== $first['id']
        || $stored['date'] !== '2026-06-15'
        || $stored['check_in_time'] !== '2026-06-15 09:00:00'
        || $stored['check_out_time'] !== null
        || (float) $stored['check_in_lat'] !== 6.5244) {
        throw new RuntimeException('Stored check-in row did not match the submitted attendance data');
    }

    expect_api(
        409,
        static fn () => $service->checkIn(
            payload($first['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
            $clientIp
        ),
        'duplicate check-in'
    );

    set_now('2026-06-15 17:00:00');
    $checkOut = $service->checkOut(
        payload($first['id'], $pin, 6.5244, 3.3792, '2026-06-15T17:00:00+01:00'),
        $clientIp
    );
    if ($checkOut['duration'] !== '8 hours 0 minutes' || $checkOut['email_sent'] !== true) {
        throw new RuntimeException('Check-out did not return the expected duration and delivery status');
    }
    if (count($gateway->checkOuts) !== 1 || $gateway->checkOuts[0]['duration'] !== '8 hours 0 minutes') {
        throw new RuntimeException('Check-out notification did not receive the computed duration');
    }

    $row->execute([':id' => $checkOut['id']]);
    $stored = $row->fetch();
    if (!is_array($stored) || $stored['check_out_time'] !== '2026-06-15 17:00:00') {
        throw new RuntimeException('Stored check-out time did not match the submitted time');
    }

    expect_api(
        409,
        static fn () => $service->checkOut(
            payload($first['id'], $pin, 6.5244, 3.3792, '2026-06-15T17:00:00+01:00'),
            $clientIp
        ),
        'check-out without active check-in'
    );

    // An overnight session remains attached to its check-in date and duration.
    $overnight = $employees->add([
        'employee_name' => "CI Flow Overnight {$suffix}",
        'designation' => 'Engineer',
        'email' => null,
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $overnight['id'];
    set_now('2026-06-15 22:00:00');
    $overnightIn = $service->checkIn(
        payload($overnight['id'], $pin, 6.5244, 3.3792, '2026-06-15T22:00:00+01:00'),
        $clientIp
    );
    set_now('2026-06-16 06:00:00');
    $overnightOut = $service->checkOut(
        payload($overnight['id'], $pin, 6.5244, 3.3792, '2026-06-16T06:00:00+01:00'),
        $clientIp
    );
    $overnightRow = $db->prepare('SELECT date, check_in_time, check_out_time FROM attendance WHERE id = :id');
    $overnightRow->execute([':id' => $overnightIn['id']]);
    $overnightStored = $overnightRow->fetch();
    if ($overnightOut['id'] !== $overnightIn['id']
        || $overnightOut['duration'] !== '8 hours 0 minutes'
        || !is_array($overnightStored)
        || $overnightStored['date'] !== '2026-06-15'
        || $overnightStored['check_out_time'] !== '2026-06-16 06:00:00') {
        throw new RuntimeException('Overnight attendance did not retain its start date and elapsed duration');
    }

    // A failing notification must never block or roll back the attendance write.
    $second = $employees->add([
        'employee_name' => "CI Flow B {$suffix}",
        'designation' => 'Engineer',
        'email' => "ci-flow-b-{$suffix}@example.test",
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $second['id'];
    $failingService = AttendanceService::fromEnvironment($db, new ThrowingGateway());
    set_now('2026-06-15 09:00:00');
    $checkInWithFailure = $failingService->checkIn(
        payload($second['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
        $clientIp
    );
    if ($checkInWithFailure['email_sent'] !== false) {
        throw new RuntimeException('A failed notification should report email_sent=false');
    }
    $count = $db->prepare('SELECT COUNT(*) FROM attendance WHERE employee_id = :employee_id');
    $count->execute([':employee_id' => $second['id']]);
    if ((int) $count->fetchColumn() !== 1) {
        throw new RuntimeException('Attendance was not persisted when the notification gateway failed');
    }

    // Stale and future location captures are rejected before any row is written.
    $third = $employees->add([
        'employee_name' => "CI Flow C {$suffix}",
        'designation' => 'Engineer',
        'email' => null,
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $third['id'];
    set_now('2026-06-15 12:00:00');
    expect_api(
        422,
        static fn () => $service->checkIn(
            payload($third['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
            $clientIp
        ),
        'stale location capture'
    );
    expect_api(
        422,
        static fn () => $service->checkIn(
            payload($third['id'], $pin, 6.5244, 3.3792, '2026-06-15T12:05:00+01:00'),
            $clientIp
        ),
        'future location capture'
    );
    $count->execute([':employee_id' => $third['id']]);
    if ((int) $count->fetchColumn() !== 0) {
        throw new RuntimeException('Rejected location captures must not create attendance rows');
    }

    // Geofence policy is evaluated from environment configuration.
    putenv('GEOFENCE_ENABLED=true');
    putenv('GEOFENCE_LATITUDE=6.5244');
    putenv('GEOFENCE_LONGITUDE=3.3792');
    putenv('GEOFENCE_RADIUS_M=500');
    putenv('GEOFENCE_MAX_ACCURACY_M=0');
    $fourth = $employees->add([
        'employee_name' => "CI Flow D {$suffix}",
        'designation' => 'Engineer',
        'email' => null,
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $fourth['id'];
    $geofenced = AttendanceService::fromEnvironment($db, new RecordingGateway());
    set_now('2026-06-15 09:00:00');
    expect_api(
        422,
        static fn () => $geofenced->checkIn(
            payload($fourth['id'], $pin, 6.7000, 3.6000, '2026-06-15T09:00:00+01:00'),
            $clientIp
        ),
        'outside geofence'
    );
    $inside = $geofenced->checkIn(
        payload($fourth['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
        $clientIp
    );
    if ($inside['employee_id'] !== $fourth['id']) {
        throw new RuntimeException('Check-in inside the geofence was not accepted');
    }
    putenv('GEOFENCE_ENABLED=false');

    // Deactivated employees cannot authenticate even with a previously valid PIN.
    $fifth = $employees->add([
        'employee_name' => "CI Flow E {$suffix}",
        'designation' => 'Engineer',
        'email' => null,
        'pin' => $pin,
    ], $adminId);
    $employeeIds[] = $fifth['id'];
    $employees->deactivate(['employee_id' => $fifth['id']], $adminId);
    expect_api(
        401,
        static fn () => $service->checkIn(
            payload($fifth['id'], $pin, 6.5244, 3.3792, '2026-06-15T09:00:00+01:00'),
            $clientIp
        ),
        'inactive employee check-in'
    );

    // Public lookup exposes only selection fields and hides inactive employees.
    $search = $employees->searchPublic("CI Flow A {$suffix}");
    if (count($search) !== 1
        || array_keys($search[0]) !== ['id', 'employee_name', 'designation']
        || $search[0]['id'] !== $first['id']) {
        throw new RuntimeException('Public employee search returned unexpected fields or results');
    }
    $inactiveSearch = $employees->searchPublic("CI Flow E {$suffix}");
    if ($inactiveSearch !== []) {
        throw new RuntimeException('Public employee search exposed an inactive employee');
    }
    expect_api(400, static fn () => $employees->searchPublic('x'), 'short public search query');

    // Import applies valid rows atomically and reports invalid rows without DB errors.
    $import = $employees->import([
        'employees' => [
            [
                'employee_name' => "CI Flow F {$suffix}",
                'designation' => 'Engineer',
                'email' => "ci-flow-f-{$suffix}@example.test",
                'pin' => '654321',
            ],
            [
                'employee_name' => "CI Flow G {$suffix}",
                'designation' => 'Engineer',
                'pin' => '12',
            ],
        ],
    ], $adminId);
    if ($import['imported'] !== 1 || $import['skipped'] !== 1 || count($import['errors']) !== 1) {
        throw new RuntimeException('Employee import did not apply valid rows and report invalid rows');
    }
    if (!str_contains($import['errors'][0], 'Row 2')) {
        throw new RuntimeException('Employee import error did not identify the invalid row');
    }
    $imported = $db->prepare('SELECT id FROM employees WHERE employee_name = :name AND designation = :designation');
    $imported->execute([':name' => "CI Flow F {$suffix}", ':designation' => 'Engineer']);
    $importedId = $imported->fetchColumn();
    if (!is_int($importedId) && !is_string($importedId)) {
        throw new RuntimeException('Imported employee was not persisted');
    }
    $employeeIds[] = (int) $importedId;

    echo "Employee PIN, check-in/out, notification failure, location policy, geofence, deactivation, lookup and import checks passed.\n";
} catch (Throwable $error) {
    $failure = $error;
} finally {
    if ($adminId !== null) {
        $deleteActivity = $db->prepare('DELETE FROM admin_activity_log WHERE admin_id = :admin_id');
        $deleteActivity->execute([':admin_id' => $adminId]);
    }
    foreach ($employeeIds as $employeeId) {
        $deleteAttendance = $db->prepare('DELETE FROM attendance WHERE employee_id = :employee_id');
        $deleteAttendance->execute([':employee_id' => $employeeId]);
    }
    foreach ($employeeIds as $employeeId) {
        $deleteEmployee = $db->prepare('DELETE FROM employees WHERE id = :id');
        $deleteEmployee->execute([':id' => $employeeId]);
        $rateIdentifiers[] = 'employee:' . $employeeId;
    }
    foreach (array_unique($rateIdentifiers) as $identifier) {
        $deleteRate = $db->prepare('DELETE FROM rate_limits WHERE identifier_hash = :hash');
        $deleteRate->execute([':hash' => hash('sha256', $identifier)]);
    }
    if ($adminId !== null) {
        $deleteAdmin = $db->prepare('DELETE FROM admin_users WHERE id = :id');
        $deleteAdmin->execute([':id' => $adminId]);
    }
}

if ($failure !== null) {
    fwrite(STDERR, $failure::class . ': ' . $failure->getMessage() . "\n");
    exit(1);
}
