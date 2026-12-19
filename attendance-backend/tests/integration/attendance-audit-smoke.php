<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AttendanceService;
use App\Services\DisabledNotificationGateway;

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
$suffix = bin2hex(random_bytes(8));
$employeeName = "CI Audit {$suffix}";
$username = "ci-audit-{$suffix}";
$adminId = null;
$employeeId = null;

try {
    $insertAdmin = $db->prepare('INSERT INTO admin_users (username, password) VALUES (:username, :password)');
    $insertAdmin->execute([':username' => $username, ':password' => 'not-used-in-this-test']);
    $adminId = (int) $db->lastInsertId();

    $insertEmployee = $db->prepare(
        'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
         VALUES (:name, :designation, NULL, NULL, 1)'
    );
    $insertEmployee->execute([':name' => $employeeName, ':designation' => 'CI']);
    $employeeId = (int) $db->lastInsertId();

    $service = AttendanceService::fromEnvironment($db, new DisabledNotificationGateway());
    $record = $service->createRecord([
        'employee_id' => $employeeId,
        'date' => '2026-01-15',
        'check_in_time' => '2026-01-15 09:00:00',
        'reason' => 'Synthetic audit integration check',
    ], $adminId);
    $service->updateRecord([
        'id' => $record['id'],
        'check_in_time' => '2026-01-15 09:15:00',
        'check_out_time' => '2026-01-15 17:00:00',
        'reason' => 'Synthetic correction check',
    ], $adminId);
    $service->deleteRecord([
        'id' => $record['id'],
        'reason' => 'Synthetic removal check',
    ], $adminId);

    $history = $service->queryAuditHistory($record['id']);
    if (count($history) !== 3 || $history[1]['admin_username'] !== $username
        || $history[1]['before_values']['check_in_time'] !== '2026-01-15 09:00:00') {
        throw new RuntimeException('Audit history query did not return the actor and decoded snapshots');
    }

    $audit = $db->prepare(
        'SELECT operation, admin_id, reason, before_values, after_values
         FROM attendance_audit_log WHERE attendance_id = :id ORDER BY id'
    );
    $audit->execute([':id' => $record['id']]);
    $entries = $audit->fetchAll();
    if (count($entries) !== 3 || array_column($entries, 'operation') !== ['created', 'updated', 'deleted']) {
        throw new RuntimeException('Create, update, and delete audit entries were not recorded in order');
    }
    if (array_filter($entries, static fn (array $entry): bool => (int) $entry['admin_id'] !== $adminId)) {
        throw new RuntimeException('Audit entries did not retain the acting administrator');
    }
    $beforeUpdate = json_decode((string) $entries[1]['before_values'], true, 512, JSON_THROW_ON_ERROR);
    $afterUpdate = json_decode((string) $entries[1]['after_values'], true, 512, JSON_THROW_ON_ERROR);
    if (($beforeUpdate['check_in_time'] ?? null) !== '2026-01-15 09:00:00'
        || ($afterUpdate['check_in_time'] ?? null) !== '2026-01-15 09:15:00'
        || ($entries[1]['reason'] ?? null) !== 'Synthetic correction check') {
        throw new RuntimeException('Update audit entry did not retain the expected before/after values and reason');
    }

    $auditRejected = false;
    try {
        $service->createRecord([
            'employee_id' => $employeeId,
            'date' => '2026-01-16',
            'check_in_time' => '2026-01-16 09:00:00',
        ], 2147483647);
    } catch (PDOException) {
        $auditRejected = true;
    }
    if (!$auditRejected) {
        throw new RuntimeException('Audit insert accepted a missing administrator');
    }

    $rollbackCheck = $db->prepare(
        'SELECT COUNT(*) FROM attendance WHERE employee_id = :employee_id AND date = :date'
    );
    $rollbackCheck->execute([':employee_id' => $employeeId, ':date' => '2026-01-16']);
    if ((int) $rollbackCheck->fetchColumn() !== 0) {
        throw new RuntimeException('Attendance creation was not rolled back when its audit write failed');
    }

    echo "Attendance create, update, delete, actor, snapshots, and atomic audit checks passed.\n";
} finally {
    if ($employeeId !== null) {
        $deleteAudit = $db->prepare('DELETE FROM attendance_audit_log WHERE admin_id = :admin_id');
        $deleteAudit->execute([':admin_id' => $adminId]);
        $deleteAttendance = $db->prepare('DELETE FROM attendance WHERE employee_id = :employee_id');
        $deleteAttendance->execute([':employee_id' => $employeeId]);
        $deleteEmployee = $db->prepare('DELETE FROM employees WHERE id = :id');
        $deleteEmployee->execute([':id' => $employeeId]);
    }
    if ($adminId !== null) {
        $deleteAdmin = $db->prepare('DELETE FROM admin_users WHERE id = :id');
        $deleteAdmin->execute([':id' => $adminId]);
    }
}
