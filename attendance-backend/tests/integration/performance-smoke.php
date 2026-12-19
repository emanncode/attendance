<?php

declare(strict_types=1);

if (getenv('GITHUB_ACTIONS') !== 'true') {
    fwrite(STDERR, "This script is restricted to the ephemeral GitHub Actions MySQL service.\n");
    exit(2);
}

require_once dirname(__DIR__, 2) . '/src/bootstrap.php';

use App\Services\AttendanceService;
use App\Services\EmployeeService;
use App\Utils\CsvExporter;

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
$suffix = bin2hex(random_bytes(6));
$employeeIds = [];
$recordCount = 20_000;
$employeesCount = 1_000;

try {
    $db->beginTransaction();
    $insertEmployee = $db->prepare(
        'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
         VALUES (:name, :designation, NULL, NULL, 1)'
    );
    for ($index = 0; $index < $employeesCount; $index++) {
        $insertEmployee->execute([
            ':name' => sprintf('Perf %s Employee %04d', $suffix, $index),
            ':designation' => 'Synthetic QA',
        ]);
        $employeeIds[] = (int) $db->lastInsertId();
    }
    $insertRecord = $db->prepare(
        'INSERT INTO attendance
            (employee_id, employee_name, designation, date, check_in_time, check_out_time)
         VALUES (:employee_id, :employee_name, :designation, :date, :check_in, :check_out)'
    );
    $rowsPerSyntheticDay = (int) ceil($recordCount / 365);
    $syntheticYearStart = new DateTimeImmutable('2025-01-01');
    for ($index = 0; $index < $recordCount; $index++) {
        $employeeIndex = $index % $employeesCount;
        $dayOffset = intdiv($index, $rowsPerSyntheticDay);
        $date = $syntheticYearStart->modify("+{$dayOffset} days")->format('Y-m-d');
        $name = sprintf('Perf %s Employee %04d', $suffix, $employeeIndex);
        $insertRecord->execute([
            ':employee_id' => $employeeIds[$employeeIndex],
            ':employee_name' => $name,
            ':designation' => 'Synthetic QA',
            ':date' => $date,
            ':check_in' => $date . ' 09:00:00',
            ':check_out' => $date . ' 17:00:00',
        ]);
    }
    $db->commit();

    $service = AttendanceService::fromEnvironment($db);
    $fullTimes = [];
    $fullRecords = [];
    for ($iteration = 0; $iteration < 3; $iteration++) {
        $started = hrtime(true);
        $fullRecords = $service->queryRecords();
        $fullTimes[] = (hrtime(true) - $started) / 1_000_000;
    }
    $fullJson = json_encode($fullRecords, JSON_THROW_ON_ERROR);

    $rangeStarted = hrtime(true);
    $rangeRecords = $service->queryRecords(['start_date' => '2025-01-14', 'end_date' => '2025-01-20']);
    $rangeMs = (hrtime(true) - $rangeStarted) / 1_000_000;
    $rangePlan = $db->query(
        "EXPLAIN SELECT id, employee_id, employee_name, designation, date, check_in_time, check_out_time
         FROM attendance WHERE date BETWEEN '2025-01-14' AND '2025-01-20'
         ORDER BY date DESC, check_in_time DESC, id DESC"
    )->fetch();

    $employeeStarted = hrtime(true);
    $adminEmployees = (new EmployeeService($db))->listAdmin();
    $employeeMs = (hrtime(true) - $employeeStarted) / 1_000_000;

    $exportStarted = hrtime(true);
    $csv = CsvExporter::attendance($fullRecords);
    $exportMs = (hrtime(true) - $exportStarted) / 1_000_000;

    if (count($fullRecords) !== $recordCount || count($rangeRecords) !== 385 || count($adminEmployees) !== $employeesCount) {
        throw new RuntimeException('Synthetic performance fixture returned unexpected query counts');
    }
    sort($fullTimes);
    printf(
        "Synthetic dataset: %s attendance / %s active employees\n" .
        "Dashboard unfiltered query: median %.1f ms; JSON %s bytes (%s gzip)\n" .
        "Seven-day query: %.1f ms; rows %s; index %s; estimated rows %s; plan %s\n" .
        "Employee list: %.1f ms; JSON %s bytes\n" .
        "CSV export: %.1f ms; %s bytes\n" .
        "Dashboard code refreshes the attendance query every 10 s (6/minute); quick-filter selection also schedules a debounced query.\n",
        number_format($recordCount),
        number_format($employeesCount),
        $fullTimes[1],
        strlen($fullJson),
        strlen((string) gzencode($fullJson, 6)),
        $rangeMs,
        number_format(count($rangeRecords)),
        $rangePlan['key'] ?? 'none',
        $rangePlan['rows'] ?? 'unknown',
        $rangePlan['Extra'] ?? '',
        $employeeMs,
        strlen(json_encode($adminEmployees, JSON_THROW_ON_ERROR)),
        $exportMs,
        strlen($csv)
    );
} finally {
    if ($db->inTransaction()) $db->rollBack();
    if ($employeeIds !== []) {
        $placeholders = implode(',', array_fill(0, count($employeeIds), '?'));
        $deleteAttendance = $db->prepare("DELETE FROM attendance WHERE employee_id IN ({$placeholders})");
        $deleteAttendance->execute($employeeIds);
        $deleteEmployees = $db->prepare("DELETE FROM employees WHERE id IN ({$placeholders})");
        $deleteEmployees->execute($employeeIds);
    }
}
