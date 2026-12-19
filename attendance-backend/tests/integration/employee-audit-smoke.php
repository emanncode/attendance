<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\EmployeeService;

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
$username = "ci-employee-audit-{$suffix}";
$adminId = null;
$employeeIds = [];
$failure = null;

try {
    $insertAdmin = $db->prepare('INSERT INTO admin_users (username, password) VALUES (:username, :password)');
    $insertAdmin->execute([':username' => $username, ':password' => 'test-only']);
    $adminId = (int) $db->lastInsertId();
    $service = new EmployeeService($db);

    $employee = $service->add([
        'employee_name' => "Audit Employee {$suffix}",
        'designation' => 'Test Engineer',
        'email' => "private-{$suffix}@example.test",
        'pin' => '001234',
    ], $adminId);
    $employeeIds[] = $employee['id'];
    $legacyPinEmployee = $db->prepare(
        'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
         VALUES (:name, :designation, NULL, NULL, 1)'
    );
    $legacyPinEmployee->execute([':name' => "Pinless Employee {$suffix}", ':designation' => 'Legacy']);
    $pinlessId = (int) $db->lastInsertId();
    $employeeIds[] = $pinlessId;
    $service->setPin(['employee_id' => $pinlessId, 'pin' => '112233'], $adminId);
    $service->setPin(['employee_id' => $employee['id'], 'pin' => '234567'], $adminId);
    $service->setPin(['employee_id' => $employee['id'], 'pin' => '345678'], $adminId);
    $service->deactivate(['employee_id' => $employee['id']], $adminId);
    $service->add([
        'employee_name' => "Audit Employee {$suffix}",
        'designation' => 'Test Engineer',
        'email' => "private-{$suffix}@example.test",
        'pin' => '456789',
    ], $adminId);

    $import = $service->import([
        'employees' => [
            ['employee_name' => "Audit Employee {$suffix}", 'designation' => 'Test Engineer', 'pin' => '567890'],
            ['employee_name' => "Imported Employee {$suffix}", 'designation' => 'QA', 'pin' => '678901'],
            ['employee_name' => "Invalid Employee {$suffix}", 'designation' => 'QA'],
        ],
    ], $adminId);
    if ($import['imported'] !== 2 || $import['skipped'] !== 1) {
        throw new RuntimeException('Import audit fixture returned unexpected counts');
    }

    $imported = $db->prepare('SELECT id FROM employees WHERE employee_name = :name');
    $imported->execute([':name' => "Imported Employee {$suffix}"]);
    $importedId = $imported->fetchColumn();
    if (!is_int($importedId) && !is_string($importedId)) {
        throw new RuntimeException('Imported audit fixture employee is missing');
    }
    $employeeIds[] = (int) $importedId;

    $events = $db->prepare(
        'SELECT entity_type, entity_id, operation, before_values, after_values, admin_id
         FROM admin_activity_log WHERE admin_id = :admin_id ORDER BY id'
    );
    $events->execute([':admin_id' => $adminId]);
    $entries = $events->fetchAll();
    $expected = [
        'employee_created',
        'employee_pin_set',
        'employee_pin_changed',
        'employee_pin_changed',
        'employee_deactivated',
        'employee_reactivated',
        'employees_imported',
    ];
    if (array_column($entries, 'operation') !== $expected) {
        throw new RuntimeException('Employee activity events were not recorded in order');
    }
    foreach ($entries as $entry) {
        if ((int) $entry['admin_id'] !== $adminId) {
            throw new RuntimeException('Employee activity event lost administrator attribution');
        }
    }
    if ($entries[0]['entity_type'] !== 'employee'
        || (int) $entries[0]['entity_id'] !== $employee['id']
        || $entries[6]['entity_type'] !== 'employee_import'
        || $entries[6]['entity_id'] !== null) {
        throw new RuntimeException('Employee activity entries have incorrect entity references');
    }
    $importSnapshot = json_decode((string) $entries[6]['after_values'], true, 512, JSON_THROW_ON_ERROR);
    if (($importSnapshot['imported'] ?? null) !== 2
        || ($importSnapshot['skipped'] ?? null) !== 1
        || count($importSnapshot['employees'] ?? []) !== 2
        || ($importSnapshot['employees'][0]['values']['pin_configured'] ?? null) !== true
        || ($importSnapshot['employees'][1]['values']['pin_configured'] ?? null) !== true) {
        throw new RuntimeException('Import after snapshot did not identify compact employee states');
    }
    $importBefore = json_decode((string) $entries[6]['before_values'], true, 512, JSON_THROW_ON_ERROR);
    if (count($importBefore['employees'] ?? []) !== 2
        || ($importBefore['employees'][0]['values']['pin_configured'] ?? null) !== true
        || !array_key_exists('values', $importBefore['employees'][1])
        || $importBefore['employees'][1]['values'] !== null) {
        throw new RuntimeException('Import before snapshot did not distinguish existing and new employees');
    }
    $auditJson = json_encode($entries, JSON_THROW_ON_ERROR);
    foreach (['001234', '112233', '234567', '345678', '456789', '567890', '678901', "private-{$suffix}@example.test", "Audit Employee {$suffix}"] as $sensitiveValue) {
        if (str_contains($auditJson, $sensitiveValue)) {
            throw new RuntimeException('Employee activity log stored a PIN, email, or employee name');
        }
    }

    $auditFailure = false;
    try {
        $service->add([
            'employee_name' => "Must Roll Back {$suffix}",
            'designation' => 'Test',
            'pin' => '777777',
        ], 2147483647);
    } catch (Throwable) {
        $auditFailure = true;
    }
    if (!$auditFailure) {
        throw new RuntimeException('Employee creation accepted a missing administrator for its audit entry');
    }
    {
        $count = $db->prepare('SELECT COUNT(*) FROM employees WHERE employee_name = :name');
        $count->execute([':name' => "Must Roll Back {$suffix}"]);
        if ((int) $count->fetchColumn() !== 0) {
            throw new RuntimeException('Employee creation was not rolled back when its audit insert failed');
        }
    }

    echo "Employee lifecycle, PIN, import accountability, privacy, attribution, and transaction rollback checks passed.\n";
} catch (Throwable $error) {
    $failure = $error;
} finally {
    if ($adminId !== null) {
        $deleteActivity = $db->prepare('DELETE FROM admin_activity_log WHERE admin_id = :admin_id');
        $deleteActivity->execute([':admin_id' => $adminId]);
    }
    foreach ($employeeIds as $employeeId) {
        $deleteEmployee = $db->prepare('DELETE FROM employees WHERE id = :id');
        $deleteEmployee->execute([':id' => $employeeId]);
    }
    foreach (["Imported Employee {$suffix}", "Must Roll Back {$suffix}"] as $syntheticName) {
        $deleteSynthetic = $db->prepare('DELETE FROM employees WHERE employee_name = :name');
        $deleteSynthetic->execute([':name' => $syntheticName]);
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
