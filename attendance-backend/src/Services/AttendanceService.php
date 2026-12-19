<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\ApiException;
use App\Utils\Clock;
use App\Utils\Validator;
use DateTimeImmutable;
use PDO;
use PDOException;
use Throwable;

final class AttendanceService
{
    private const DUMMY_PIN_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';

    public function __construct(
        private readonly PDO $db,
        private readonly NotificationGateway $notifications,
        private readonly RateLimiter $rateLimiter,
        private readonly GeofencePolicy $geofence
    ) {
    }

    public static function fromEnvironment(PDO $db, ?NotificationGateway $notifications = null): self
    {
        return new self(
            $db,
            $notifications ?? NotificationGatewayFactory::fromEnvironment(),
            new RateLimiter($db),
            GeofencePolicy::fromEnvironment()
        );
    }

    /**
     * @param array<string, mixed> $data
     * @return array{id: int, employee_id: int, employee_name: string, check_in_time: string, email_sent: bool}
     */
    public function checkIn(array $data, string $ipAddress): array
    {
        $employee = $this->authenticateEmployee($data, $ipAddress);
        $location = $this->location($data);

        $now = Clock::now();
        $nowString = $now->format('Y-m-d H:i:s');
        $today = $now->format('Y-m-d');

        $this->db->beginTransaction();
        try {
            $locked = $this->lockEmployee($employee);
            $existing = $this->findAttendanceForDate((int) $locked['id'], $today);
            if (is_array($existing)) {
                if ($existing['check_out_time'] === null) {
                    throw new ApiException(409, 'Already checked in today. Please check out first.');
                }
                throw new ApiException(409, 'Attendance already completed for today.');
            }

            $insert = $this->db->prepare(
                'INSERT INTO attendance
                    (employee_id, employee_name, designation, check_in_time, check_in_lat, check_in_lng,
                     check_in_accuracy_m, check_in_captured_at, date)
                 VALUES
                    (:employee_id, :employee_name, :designation, :check_in_time, :check_in_lat, :check_in_lng,
                     :check_in_accuracy_m, :check_in_captured_at, :date)'
            );
            $insert->execute([
                ':employee_id' => (int) $locked['id'],
                ':employee_name' => (string) $locked['employee_name'],
                ':designation' => (string) $locked['designation'],
                ':check_in_time' => $nowString,
                ':check_in_lat' => $location['latitude'],
                ':check_in_lng' => $location['longitude'],
                ':check_in_accuracy_m' => $location['accuracy_m'],
                ':check_in_captured_at' => $location['captured_at'],
                ':date' => $today,
            ]);
            $recordId = (int) $this->db->lastInsertId();
            $this->db->commit();
        } catch (PDOException $e) {
            $this->rollBack();
            if ($this->isDuplicateKey($e)) {
                throw new ApiException(409, 'Attendance already exists for today.');
            }
            throw $e;
        } catch (Throwable $e) {
            $this->rollBack();
            throw $e;
        }

        try {
            $emailSent = $this->notifications->sendCheckIn(
                (string) $locked['employee_name'],
                (string) $locked['designation'],
                $nowString,
                is_string($locked['email']) && $locked['email'] !== '' ? $locked['email'] : null
            );
        } catch (Throwable $e) {
            error_log('Check-in notification failed: ' . $e->getMessage());
            $emailSent = false;
        }

        return [
            'id' => $recordId,
            'employee_id' => (int) $locked['id'],
            'employee_name' => (string) $locked['employee_name'],
            'check_in_time' => $nowString,
            'email_sent' => $emailSent,
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array{id: int, employee_id: int, employee_name: string, check_out_time: string, duration: string, email_sent: bool}
     */
    public function checkOut(array $data, string $ipAddress): array
    {
        $employee = $this->authenticateEmployee($data, $ipAddress);
        $location = $this->location($data);

        $now = Clock::now();
        $nowString = $now->format('Y-m-d H:i:s');

        $this->db->beginTransaction();
        try {
            $locked = $this->lockEmployee($employee);

            $find = $this->db->prepare(
                'SELECT id, check_in_time
                 FROM attendance
                 WHERE employee_id = :employee_id AND check_out_time IS NULL
                 ORDER BY check_in_time DESC, id DESC
                 LIMIT 1
                 FOR UPDATE'
            );
            $find->execute([':employee_id' => (int) $locked['id']]);
            $record = $find->fetch();
            if (!is_array($record)) {
                throw new ApiException(409, 'No active check-in record found. Please check in first.');
            }

            $checkIn = new DateTimeImmutable((string) $record['check_in_time'], app_timezone());
            if ($now <= $checkIn) {
                throw new ApiException(422, 'Check-out time must be after check-in time.');
            }

            $update = $this->db->prepare(
                'UPDATE attendance
                 SET check_out_time = :check_out_time,
                     check_out_lat = :check_out_lat,
                     check_out_lng = :check_out_lng,
                     check_out_accuracy_m = :check_out_accuracy_m,
                     check_out_captured_at = :check_out_captured_at
                 WHERE id = :id AND check_out_time IS NULL'
            );
            $update->execute([
                ':check_out_time' => $nowString,
                ':check_out_lat' => $location['latitude'],
                ':check_out_lng' => $location['longitude'],
                ':check_out_accuracy_m' => $location['accuracy_m'],
                ':check_out_captured_at' => $location['captured_at'],
                ':id' => (int) $record['id'],
            ]);

            if ($update->rowCount() !== 1) {
                throw new ApiException(409, 'Attendance record changed while checking out. Please try again.');
            }

            $this->db->commit();
        } catch (Throwable $e) {
            $this->rollBack();
            throw $e;
        }

        $duration = self::formatDuration($checkIn, $now);
        try {
            $emailSent = $this->notifications->sendCheckOut(
                (string) $locked['employee_name'],
                (string) $record['check_in_time'],
                $nowString,
                $duration,
                is_string($locked['email']) && $locked['email'] !== '' ? $locked['email'] : null
            );
        } catch (Throwable $e) {
            error_log('Check-out notification failed: ' . $e->getMessage());
            $emailSent = false;
        }

        return [
            'id' => (int) $record['id'],
            'employee_id' => (int) $locked['id'],
            'employee_name' => (string) $locked['employee_name'],
            'check_out_time' => $nowString,
            'duration' => $duration,
            'email_sent' => $emailSent,
        ];
    }

    /**
     * Admin record listing with optional filters.
     *
     * @param array{start_date?: ?string, end_date?: ?string, employee_name?: ?string, employee_id?: ?int} $filters
     * @return list<array<string, mixed>>
     */
    public function queryRecords(array $filters = []): array
    {
        $startInput = $filters['start_date'] ?? null;
        $endInput = $filters['end_date'] ?? null;
        if ($startInput === '') {
            $startInput = null;
        }
        if ($endInput === '') {
            $endInput = null;
        }
        if (($startInput !== null && !is_string($startInput)) || ($endInput !== null && !is_string($endInput))) {
            Validator::fail('start_date', 'Start and end dates must be strings');
        }
        [$startDate, $endDate] = Validator::dateRange($startInput, $endInput);

        $employeeNameInput = $filters['employee_name'] ?? null;
        if ($employeeNameInput === '') {
            $employeeNameInput = null;
        }
        $employeeName = null;
        if ($employeeNameInput !== null) {
            if (!is_string($employeeNameInput)) {
                Validator::fail('employee_name', 'Employee name filter must be a string');
            }
            $trimmed = trim($employeeNameInput);
            if ($trimmed !== '') {
                $employeeName = Validator::requiredString(['employee_name' => $trimmed], 'employee_name', 1, 255);
            }
        }

        $employeeIdInput = $filters['employee_id'] ?? null;
        $employeeId = null;
        if ($employeeIdInput !== null) {
            $employeeId = Validator::requiredInt(['employee_id' => $employeeIdInput], 'employee_id', 1);
        }

        $sql = $this->recordSelectSql() . ' WHERE 1 = 1';
        $params = [];

        if ($startDate !== null && $endDate !== null) {
            $sql .= ' AND date BETWEEN :start_date AND :end_date';
            $params[':start_date'] = $startDate;
            $params[':end_date'] = $endDate;
        }
        if ($employeeName !== null) {
            $sql .= " AND employee_name LIKE :employee_name ESCAPE '!'";
            $params[':employee_name'] = '%' . Validator::likeTerm($employeeName) . '%';
        }
        if ($employeeId !== null) {
            $sql .= ' AND employee_id = :employee_id';
            $params[':employee_id'] = $employeeId;
        }

        $sql .= ' ORDER BY date DESC, check_in_time DESC, id DESC';
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        return array_map(fn (array $row): array => $this->mapRecord($row), $stmt->fetchAll());
    }

    /**
     * Backwards-compatible listing for the authenticated /get-records.php
     * endpoint: a specific employee's last 30 records, or one day's records.
     *
     * @return list<array<string, mixed>>
     */
    public function recordsForEmployeeOrDate(?string $employeeName, ?string $date): array
    {
        if ($employeeName !== null && trim($employeeName) !== '') {
            $name = Validator::requiredString(['employee_name' => $employeeName], 'employee_name', 1, 255);
            $stmt = $this->db->prepare(
                $this->recordSelectSql()
                . ' WHERE employee_name = :employee_name
                   ORDER BY date DESC, check_in_time DESC, id DESC
                   LIMIT 30'
            );
            $stmt->execute([':employee_name' => $name]);
        } else {
            $day = Validator::date($date ?? Clock::today(), 'date');
            $stmt = $this->db->prepare(
                $this->recordSelectSql()
                . ' WHERE date = :date
                   ORDER BY check_in_time DESC, id DESC'
            );
            $stmt->execute([':date' => $day]);
        }

        return array_map(fn (array $row): array => $this->mapRecord($row), $stmt->fetchAll());
    }

    /**
     * Distinct employee labels found on attendance rows, for historical
     * filtering (includes deactivated or unmatched legacy names).
     *
     * @return list<array{employee_name: string, designation: string}>
     */
    public function listRecordedEmployees(): array
    {
        $stmt = $this->db->query(
            'SELECT employee_name, designation
             FROM attendance
             GROUP BY employee_name, designation
             ORDER BY employee_name ASC, designation ASC'
        );

        $employees = [];
        foreach ($stmt->fetchAll() as $row) {
            $employees[] = [
                'employee_name' => (string) $row['employee_name'],
                'designation' => (string) $row['designation'],
            ];
        }

        return $employees;
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function createRecord(array $data, int $adminId): array
    {
        $reason = Validator::optionalString($data, 'reason', 1, 1000);
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);
        $date = Validator::date(
            Validator::requiredString($data, 'date', 1, 10),
            'date'
        );
        $checkInTime = Validator::dateTime(
            Validator::requiredString($data, 'check_in_time', 1, 19),
            'check_in_time'
        );
        if (substr($checkInTime, 0, 10) !== $date) {
            Validator::fail('date', 'Date must match the check-in date');
        }

        $checkOutTime = Validator::optionalDateTime($data, 'check_out_time');
        if ($checkOutTime !== null && $checkOutTime <= $checkInTime) {
            Validator::fail('check_out_time', 'Check-out time must be after check-in time', 422);
        }

        $checkInLocation = $this->optionalCoordinates($data, 'check_in');
        $checkOutLocation = $this->optionalCoordinates($data, 'check_out');
        $hasCheckOutLocation = $checkOutLocation['lat'] !== null
            || $checkOutLocation['accuracy_m'] !== null
            || $checkOutLocation['captured_at'] !== null;
        if ($checkOutTime === null && $hasCheckOutLocation) {
            Validator::fail('check_out_time', 'Check-out time is required when check-out coordinates are provided');
        }

        $this->db->beginTransaction();
        try {
            $employee = $this->findEmployeeForAdmin($employeeId, true);
            if ((int) $employee['is_active'] !== 1) {
                throw new ApiException(422, 'Employee is not active');
            }

            $insert = $this->db->prepare(
                'INSERT INTO attendance
                    (employee_id, employee_name, designation, date, check_in_time, check_out_time,
                     check_in_lat, check_in_lng, check_in_accuracy_m, check_in_captured_at,
                     check_out_lat, check_out_lng, check_out_accuracy_m, check_out_captured_at)
                 VALUES
                    (:employee_id, :employee_name, :designation, :date, :check_in_time, :check_out_time,
                     :check_in_lat, :check_in_lng, :check_in_accuracy_m, :check_in_captured_at,
                     :check_out_lat, :check_out_lng, :check_out_accuracy_m, :check_out_captured_at)'
            );
            $insert->execute([
                ':employee_id' => $employeeId,
                ':employee_name' => (string) $employee['employee_name'],
                ':designation' => (string) $employee['designation'],
                ':date' => $date,
                ':check_in_time' => $checkInTime,
                ':check_out_time' => $checkOutTime,
                ':check_in_lat' => $checkInLocation['lat'],
                ':check_in_lng' => $checkInLocation['lng'],
                ':check_in_accuracy_m' => $checkInLocation['accuracy_m'],
                ':check_in_captured_at' => $checkInLocation['captured_at'],
                ':check_out_lat' => $checkOutLocation['lat'],
                ':check_out_lng' => $checkOutLocation['lng'],
                ':check_out_accuracy_m' => $checkOutLocation['accuracy_m'],
                ':check_out_captured_at' => $checkOutLocation['captured_at'],
            ]);
            $id = (int) $this->db->lastInsertId();
            $this->writeAttendanceAudit($id, $adminId, 'created', null, [
                'employee_id' => $employeeId,
                'date' => $date,
                'check_in_time' => $checkInTime,
                'check_out_time' => $checkOutTime,
            ], $reason);
            $this->db->commit();
        } catch (PDOException $e) {
            $this->rollBack();
            if ($this->isDuplicateKey($e)) {
                throw new ApiException(409, 'An attendance record already exists for this employee on that date.');
            }
            throw $e;
        } catch (Throwable $e) {
            $this->rollBack();
            throw $e;
        }

        return [
            'id' => $id,
            'employee_id' => $employeeId,
            'employee_name' => (string) $employee['employee_name'],
            'designation' => (string) $employee['designation'],
            'date' => $date,
            'check_in_time' => $checkInTime,
            'check_out_time' => $checkOutTime,
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array{id: int}
     */
    public function updateRecord(array $data, int $adminId): array
    {
        $id = Validator::requiredInt($data, 'id', 1);
        $reason = Validator::optionalString($data, 'reason', 1, 1000);

        $hasCheckIn = array_key_exists('check_in_time', $data);
        $hasCheckOut = array_key_exists('check_out_time', $data);
        if (!$hasCheckIn && !$hasCheckOut) {
            throw new ApiException(400, 'No fields to update');
        }

        $newCheckIn = null;
        if ($hasCheckIn) {
            if (!is_string($data['check_in_time'])) {
                Validator::fail('check_in_time', "Field 'check_in_time' must be a string");
            }
            $newCheckIn = Validator::dateTime(trim($data['check_in_time']), 'check_in_time');
        }

        $checkOutMode = 'unchanged';
        $newCheckOut = null;
        if ($hasCheckOut) {
            $value = $data['check_out_time'];
            if ($value === null) {
                $checkOutMode = 'clear';
            } elseif (is_string($value)) {
                $newCheckOut = Validator::dateTime(trim($value), 'check_out_time');
                $checkOutMode = 'set';
            } else {
                Validator::fail('check_out_time', "Field 'check_out_time' must be a datetime or null");
            }
        }

        $this->db->beginTransaction();
        try {
            $select = $this->db->prepare(
                'SELECT id, employee_id, date, check_in_time, check_out_time
                 FROM attendance
                 WHERE id = :id
                 LIMIT 1
                 FOR UPDATE'
            );
            $select->execute([':id' => $id]);
            $existing = $select->fetch();
            if (!is_array($existing)) {
                throw new ApiException(404, 'Record not found');
            }

            $effectiveCheckIn = $newCheckIn ?? (string) $existing['check_in_time'];
            $existingCheckOut = $existing['check_out_time'] === null ? null : (string) $existing['check_out_time'];

            if ($checkOutMode === 'set' && $newCheckOut !== null && $newCheckOut <= $effectiveCheckIn) {
                Validator::fail('check_out_time', 'Check-out time must be after check-in time', 422);
            }
            if ($checkOutMode === 'unchanged' && $existingCheckOut !== null && $existingCheckOut <= $effectiveCheckIn) {
                Validator::fail('check_out_time', 'Check-out time must be after check-in time', 422);
            }

            $updates = [];
            $params = [':id' => $id];
            if ($hasCheckIn && $newCheckIn !== null) {
                $updates[] = 'check_in_time = :check_in_time';
                $updates[] = 'date = :date';
                $params[':check_in_time'] = $newCheckIn;
                $params[':date'] = substr($newCheckIn, 0, 10);
            }
            if ($checkOutMode === 'set' && $newCheckOut !== null) {
                $updates[] = 'check_out_time = :check_out_time';
                $params[':check_out_time'] = $newCheckOut;
            } elseif ($checkOutMode === 'clear') {
                $updates[] = 'check_out_time = NULL';
                $updates[] = 'check_out_lat = NULL';
                $updates[] = 'check_out_lng = NULL';
                $updates[] = 'check_out_accuracy_m = NULL';
                $updates[] = 'check_out_captured_at = NULL';
            }

            if ($updates === []) {
                throw new ApiException(400, 'No fields to update');
            }

            $beforeValues = [
                'employee_id' => $existing['employee_id'] === null ? null : (int) $existing['employee_id'],
                'date' => (string) $existing['date'],
                'check_in_time' => (string) $existing['check_in_time'],
                'check_out_time' => $existingCheckOut,
            ];
            $afterValues = [
                'employee_id' => $existing['employee_id'] === null ? null : (int) $existing['employee_id'],
                'date' => substr($effectiveCheckIn, 0, 10),
                'check_in_time' => $effectiveCheckIn,
                'check_out_time' => $checkOutMode === 'clear' ? null : ($newCheckOut ?? $existingCheckOut),
            ];

            $sql = 'UPDATE attendance SET ' . implode(', ', $updates) . ' WHERE id = :id';
            $update = $this->db->prepare($sql);
            $update->execute($params);
            if ($beforeValues !== $afterValues) {
                $this->writeAttendanceAudit($id, $adminId, 'updated', $beforeValues, $afterValues, $reason);
            }
            $this->db->commit();
        } catch (PDOException $e) {
            $this->rollBack();
            if ($this->isDuplicateKey($e)) {
                throw new ApiException(409, 'An attendance record already exists for this employee on that date.');
            }
            throw $e;
        } catch (Throwable $e) {
            $this->rollBack();
            throw $e;
        }

        return ['id' => $id];
    }

    /** @param array<string, mixed> $data */
    public function deleteRecord(array $data, int $adminId): void
    {
        $id = Validator::requiredInt($data, 'id', 1);
        $reason = Validator::optionalString($data, 'reason', 1, 1000);

        $this->db->beginTransaction();
        try {
            $select = $this->db->prepare(
                'SELECT id, employee_id, date, check_in_time, check_out_time
                 FROM attendance WHERE id = :id LIMIT 1 FOR UPDATE'
            );
            $select->execute([':id' => $id]);
            $existing = $select->fetch();
            if (!is_array($existing)) {
                throw new ApiException(404, 'Record not found');
            }

            $delete = $this->db->prepare('DELETE FROM attendance WHERE id = :id');
            $delete->execute([':id' => $id]);
            if ($delete->rowCount() !== 1) {
                throw new ApiException(409, 'Attendance record changed while deleting. Please try again.');
            }
            $this->writeAttendanceAudit($id, $adminId, 'deleted', [
                'employee_id' => $existing['employee_id'] === null ? null : (int) $existing['employee_id'],
                'date' => (string) $existing['date'],
                'check_in_time' => (string) $existing['check_in_time'],
                'check_out_time' => $existing['check_out_time'] === null ? null : (string) $existing['check_out_time'],
            ], null, $reason);
            $this->db->commit();
        } catch (Throwable $e) {
            $this->rollBack();
            throw $e;
        }
    }

    /** @return list<array<string, mixed>> */
    public function queryAuditHistory(int $attendanceId): array
    {
        $stmt = $this->db->prepare(
            'SELECT l.id, l.attendance_id, l.operation, l.changed_at, l.reason,
                    l.before_values, l.after_values, l.admin_id, a.username AS admin_username
             FROM attendance_audit_log l
             INNER JOIN admin_users a ON a.id = l.admin_id
             WHERE l.attendance_id = :attendance_id
             ORDER BY l.id DESC
             LIMIT 100'
        );
        $stmt->execute([':attendance_id' => $attendanceId]);

        $entries = [];
        foreach ($stmt->fetchAll() as $row) {
            $entries[] = [
                'id' => (int) $row['id'],
                'attendance_id' => (int) $row['attendance_id'],
                'operation' => (string) $row['operation'],
                'changed_at' => (string) $row['changed_at'],
                'reason' => $row['reason'] === null ? null : (string) $row['reason'],
                'before_values' => $row['before_values'] === null
                    ? null
                    : json_decode((string) $row['before_values'], true, 512, JSON_THROW_ON_ERROR),
                'after_values' => $row['after_values'] === null
                    ? null
                    : json_decode((string) $row['after_values'], true, 512, JSON_THROW_ON_ERROR),
                'admin_id' => (int) $row['admin_id'],
                'admin_username' => (string) $row['admin_username'],
            ];
        }

        return $entries;
    }

    /** @return array{date: string, total: int, on_time: int, late: int} */
    public function dailyStats(?string $date = null): array
    {
        $day = Validator::date($date ?? Clock::today(), 'date');
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) AS total,
                    COALESCE(SUM(CASE WHEN TIME(check_in_time) <= '09:30:00' THEN 1 ELSE 0 END), 0) AS on_time,
                    COALESCE(SUM(CASE WHEN TIME(check_in_time) > '09:30:00' THEN 1 ELSE 0 END), 0) AS late
             FROM attendance
             WHERE date = :date"
        );
        $stmt->execute([':date' => $day]);
        $row = $stmt->fetch();

        return [
            'date' => $day,
            'total' => (int) ($row['total'] ?? 0),
            'on_time' => (int) ($row['on_time'] ?? 0),
            'late' => (int) ($row['late'] ?? 0),
        ];
    }

    public static function formatDuration(DateTimeImmutable $checkIn, DateTimeImmutable $checkOut): string
    {
        $seconds = max(0, $checkOut->getTimestamp() - $checkIn->getTimestamp());
        $totalMinutes = intdiv($seconds, 60);
        $hours = intdiv($totalMinutes, 60);
        $minutes = $totalMinutes % 60;

        return sprintf('%d hours %d minutes', $hours, $minutes);
    }

    /**
     * Verify employee identity using employee_id + attendance PIN. Failed
     * attempts are rate-limited per employee and per client IP.
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private function authenticateEmployee(array $data, string $ipAddress): array
    {
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);
        $pin = Validator::pin($data, 'pin', true);

        $maxEmployeeAttempts = env_int('ATTENDANCE_PIN_MAX_ATTEMPTS', 5, 1, 1000);
        $maxIpAttempts = env_int('ATTENDANCE_PIN_IP_MAX_ATTEMPTS', 30, 1, 100000);
        $windowSeconds = env_int('ATTENDANCE_PIN_WINDOW_SECONDS', 900, 60, 86400);
        $employeeKey = 'employee:' . $employeeId;
        $ipKey = $ipAddress !== '' ? $ipAddress : 'unknown';

        $this->rateLimiter->consumeAttempt('attendance_pin_ip', $ipKey, $maxIpAttempts, $windowSeconds);
        $this->rateLimiter->consumeAttempt('attendance_pin_employee', $employeeKey, $maxEmployeeAttempts, $windowSeconds);

        $stmt = $this->db->prepare(
            'SELECT id, employee_name, designation, email, is_active, pin_hash
             FROM employees
             WHERE id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $employeeId]);
        $employee = $stmt->fetch();

        $hasUsablePin = is_array($employee)
            && (int) $employee['is_active'] === 1
            && is_string($employee['pin_hash'])
            && $employee['pin_hash'] !== '';
        $hash = $hasUsablePin ? (string) $employee['pin_hash'] : self::DUMMY_PIN_HASH;
        $pinValid = password_verify($pin, $hash);

        if (!$hasUsablePin || !$pinValid) {
            throw new ApiException(401, 'Invalid employee or attendance PIN');
        }

        $this->rateLimiter->clear('attendance_pin_ip', $ipKey);
        $this->rateLimiter->clear('attendance_pin_employee', $employeeKey);

        if (password_needs_rehash($hash, PASSWORD_DEFAULT)) {
            $rehash = $this->db->prepare('UPDATE employees SET pin_hash = :pin_hash WHERE id = :id');
            $rehash->execute([
                ':pin_hash' => password_hash($pin, PASSWORD_DEFAULT),
                ':id' => $employeeId,
            ]);
        }

        return $employee;
    }

    /**
     * Re-check the employee while holding a row lock for the duration of the
     * attendance transaction. This closes races with deactivation/PIN resets.
     *
     * @param array<string, mixed> $employee
     * @return array<string, mixed>
     */
    private function lockEmployee(array $employee): array
    {
        $stmt = $this->db->prepare(
            'SELECT id, employee_name, designation, email, is_active, pin_hash
             FROM employees
             WHERE id = :id
             LIMIT 1
             FOR UPDATE'
        );
        $stmt->execute([':id' => (int) $employee['id']]);
        $locked = $stmt->fetch();

        if (
            !is_array($locked)
            || (int) $locked['is_active'] !== 1
            || !is_string($locked['pin_hash'])
            || $locked['pin_hash'] === ''
            || !hash_equals((string) $employee['pin_hash'], $locked['pin_hash'])
        ) {
            throw new ApiException(401, 'Invalid employee or attendance PIN');
        }

        return $locked;
    }

    /** @return array<string, mixed>|null */
    private function findAttendanceForDate(int $employeeId, string $date): ?array
    {
        $stmt = $this->db->prepare(
            'SELECT id, check_out_time
             FROM attendance
             WHERE employee_id = :employee_id AND date = :date
             LIMIT 1
             FOR UPDATE'
        );
        $stmt->execute([
            ':employee_id' => $employeeId,
            ':date' => $date,
        ]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    /**
     * Validate browser geolocation and enforce optional freshness/geofence
     * policy. Returns normalized database-ready strings.
     *
     * @param array<string, mixed> $data
     * @return array{latitude: string, longitude: string, accuracy_m: string, captured_at: string}
     */
    private function location(array $data): array
    {
        $latitude = Validator::number($data, 'latitude', -90, 90);
        $longitude = Validator::number($data, 'longitude', -180, 180);
        $accuracy = Validator::number($data, 'accuracy_m', 0, 100000);
        $capturedRaw = Validator::requiredString($data, 'captured_at', 20, 40);
        $captured = Validator::isoDateTime($capturedRaw, 'captured_at');

        $now = Clock::now();
        $ageSeconds = $now->getTimestamp() - $captured->getTimestamp();
        $maxAge = env_int('GEOLOCATION_MAX_AGE_SECONDS', 300, 10, 3600);
        $maxFuture = env_int('GEOLOCATION_MAX_FUTURE_SECONDS', 60, 0, 3600);
        if ($ageSeconds > $maxAge) {
            throw new ApiException(422, 'Location capture is stale. Please recapture your location and try again.', [
                'errors' => ['captured_at' => 'Location capture is stale.'],
            ]);
        }
        if ($ageSeconds < -$maxFuture) {
            throw new ApiException(422, 'Location capture time is invalid. Check your device clock and try again.', [
                'errors' => ['captured_at' => 'Location capture time is invalid.'],
            ]);
        }

        $this->geofence->assertWithin($latitude, $longitude, $accuracy);

        return [
            'latitude' => number_format($latitude, 8, '.', ''),
            'longitude' => number_format($longitude, 8, '.', ''),
            'accuracy_m' => number_format($accuracy, 2, '.', ''),
            'captured_at' => $captured->setTimezone(app_timezone())->format('Y-m-d H:i:s'),
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array{lat: ?string, lng: ?string, accuracy_m: ?string, captured_at: ?string}
     */
    private function optionalCoordinates(array $data, string $prefix): array
    {
        $latField = $prefix . '_lat';
        $lngField = $prefix . '_lng';
        $accuracyField = $prefix . '_accuracy_m';
        $capturedField = $prefix . '_captured_at';

        $hasLat = array_key_exists($latField, $data) && $data[$latField] !== null && $data[$latField] !== '';
        $hasLng = array_key_exists($lngField, $data) && $data[$lngField] !== null && $data[$lngField] !== '';
        if ($hasLat !== $hasLng) {
            Validator::fail($hasLat ? $lngField : $latField, 'Latitude and longitude must be provided together');
        }

        $lat = $hasLat ? Validator::number($data, $latField, -90, 90) : null;
        $lng = $hasLng ? Validator::number($data, $lngField, -180, 180) : null;
        $accuracy = Validator::optionalNumber($data, $accuracyField, 0, 100000);
        $captured = Validator::optionalDateTime($data, $capturedField);

        if ($lat === null && ($accuracy !== null || $captured !== null)) {
            Validator::fail($latField, 'Coordinates are required when accuracy or capture time is provided');
        }

        return [
            'lat' => $lat !== null ? number_format($lat, 8, '.', '') : null,
            'lng' => $lng !== null ? number_format($lng, 8, '.', '') : null,
            'accuracy_m' => $accuracy !== null ? number_format($accuracy, 2, '.', '') : null,
            'captured_at' => $captured,
        ];
    }

    /** @return array<string, mixed> */
    private function findEmployeeForAdmin(int $employeeId, bool $forUpdate): array
    {
        $sql = 'SELECT id, employee_name, designation, is_active FROM employees WHERE id = :id LIMIT 1';
        if ($forUpdate) {
            $sql .= ' FOR UPDATE';
        }
        $stmt = $this->db->prepare($sql);
        $stmt->execute([':id' => $employeeId]);
        $employee = $stmt->fetch();
        if (!is_array($employee)) {
            throw new ApiException(404, 'Employee not found');
        }

        return $employee;
    }

    private function recordSelectSql(): string
    {
        return 'SELECT id, employee_id, employee_name, designation, date,
                       check_in_time, check_out_time,
                       check_in_lat, check_in_lng, check_in_accuracy_m, check_in_captured_at,
                       check_out_lat, check_out_lng, check_out_accuracy_m, check_out_captured_at,
                       created_at, updated_at
                FROM attendance';
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private function mapRecord(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'employee_id' => $row['employee_id'] === null ? null : (int) $row['employee_id'],
            'employee_name' => (string) $row['employee_name'],
            'designation' => (string) $row['designation'],
            'check_in_time' => (string) $row['check_in_time'],
            'check_out_time' => $row['check_out_time'] === null ? null : (string) $row['check_out_time'],
            'date' => (string) $row['date'],
            'check_in_lat' => $row['check_in_lat'] === null ? null : (string) $row['check_in_lat'],
            'check_in_lng' => $row['check_in_lng'] === null ? null : (string) $row['check_in_lng'],
            'check_in_accuracy_m' => $row['check_in_accuracy_m'] === null ? null : (string) $row['check_in_accuracy_m'],
            'check_in_captured_at' => $row['check_in_captured_at'] === null ? null : (string) $row['check_in_captured_at'],
            'check_out_lat' => $row['check_out_lat'] === null ? null : (string) $row['check_out_lat'],
            'check_out_lng' => $row['check_out_lng'] === null ? null : (string) $row['check_out_lng'],
            'check_out_accuracy_m' => $row['check_out_accuracy_m'] === null ? null : (string) $row['check_out_accuracy_m'],
            'check_out_captured_at' => $row['check_out_captured_at'] === null ? null : (string) $row['check_out_captured_at'],
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
    }

    private function isDuplicateKey(PDOException $e): bool
    {
        return (string) $e->getCode() === '23000' && (int) ($e->errorInfo[1] ?? 0) === 1062;
    }

    private function rollBack(): void
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }
    }

    /** @param array<string, mixed>|null $beforeValues @param array<string, mixed>|null $afterValues */
    private function writeAttendanceAudit(
        int $attendanceId,
        int $adminId,
        string $operation,
        ?array $beforeValues,
        ?array $afterValues,
        ?string $reason
    ): void {
        $stmt = $this->db->prepare(
            'INSERT INTO attendance_audit_log
                (attendance_id, admin_id, operation, changed_at, reason, before_values, after_values)
             VALUES
                (:attendance_id, :admin_id, :operation, :changed_at, :reason, :before_values, :after_values)'
        );
        $stmt->execute([
            ':attendance_id' => $attendanceId,
            ':admin_id' => $adminId,
            ':operation' => $operation,
            ':changed_at' => Clock::now()->format('Y-m-d H:i:s'),
            ':reason' => $reason,
            ':before_values' => $beforeValues === null ? null : json_encode($beforeValues, JSON_THROW_ON_ERROR),
            ':after_values' => $afterValues === null ? null : json_encode($afterValues, JSON_THROW_ON_ERROR),
        ]);
    }
}
