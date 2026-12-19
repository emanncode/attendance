<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\ApiException;
use App\Utils\Validator;
use PDO;
use PDOException;
use Throwable;

final class EmployeeService
{
    public function __construct(private readonly PDO $db)
    {
    }

    /**
     * Public autocomplete lookup. Requires a partial name and returns only the
     * minimum fields needed to select an employee; never emails or PIN data.
     *
     * @return list<array{id: int, employee_name: string, designation: string}>
     */
    public function searchPublic(string $query): array
    {
        $query = trim($query);
        $length = mb_strlen($query, 'UTF-8');
        if ($length < 2 || $length > 100) {
            throw new ApiException(400, 'Search query must be between 2 and 100 characters', [
                'errors' => ['q' => 'Search query must be between 2 and 100 characters'],
            ]);
        }

        $stmt = $this->db->prepare(
            "SELECT id, employee_name, designation
             FROM employees
             WHERE is_active = 1 AND employee_name LIKE :term ESCAPE '!'
             ORDER BY CASE WHEN employee_name = :exact THEN 0 ELSE 1 END, employee_name ASC, id ASC
             LIMIT 10"
        );
        $stmt->execute([
            ':term' => '%' . Validator::likeTerm($query) . '%',
            ':exact' => $query,
        ]);

        $results = [];
        foreach ($stmt->fetchAll() as $row) {
            $results[] = [
                'id' => (int) $row['id'],
                'employee_name' => (string) $row['employee_name'],
                'designation' => (string) $row['designation'],
            ];
        }

        return $results;
    }

    /**
     * @return list<array{id: int, employee_name: string, designation: string, email: ?string, has_pin: bool, is_active: int, created_at: string}>
     */
    public function listAdmin(): array
    {
        $stmt = $this->db->query(
            'SELECT id, employee_name, designation, email, (pin_hash IS NOT NULL) AS has_pin, is_active, created_at
             FROM employees
             WHERE is_active = 1
             ORDER BY employee_name ASC, id ASC'
        );

        $employees = [];
        foreach ($stmt->fetchAll() as $row) {
            $employees[] = [
                'id' => (int) $row['id'],
                'employee_name' => (string) $row['employee_name'],
                'designation' => (string) $row['designation'],
                'email' => $row['email'] === null ? null : (string) $row['email'],
                'has_pin' => (int) $row['has_pin'] === 1,
                'is_active' => (int) $row['is_active'],
                'created_at' => (string) $row['created_at'],
            ];
        }

        return $employees;
    }

    /** @param array<string, mixed> $data */
    public function add(array $data, int $adminId): array
    {
        $name = Validator::requiredString($data, 'employee_name', 1, 255);
        $designation = Validator::requiredString($data, 'designation', 1, 255);
        $email = Validator::optionalEmail($data, 'email');
        $pin = Validator::pin($data, 'pin', true);
        $pinHash = password_hash((string) $pin, PASSWORD_DEFAULT);

        $this->db->beginTransaction();
        try {
            $find = $this->db->prepare(
                'SELECT id, is_active, pin_hash, email FROM employees WHERE employee_name = :name AND designation = :designation LIMIT 1 FOR UPDATE'
            );
            $find->execute([':name' => $name, ':designation' => $designation]);
            $existing = $find->fetch();

            if (is_array($existing)) {
                if ((int) $existing['is_active'] === 1) {
                    throw new ApiException(409, 'An employee with this name and designation already exists');
                }

                $reactivate = $this->db->prepare(
                    'UPDATE employees
                     SET email = :email, pin_hash = :pin_hash, is_active = 1
                     WHERE id = :id'
                );
                $reactivate->execute([
                    ':email' => $email,
                    ':pin_hash' => $pinHash,
                    ':id' => (int) $existing['id'],
                ]);
                $id = (int) $existing['id'];
                $this->writeAdminActivity(
                    $adminId,
                    $id,
                    'employee_reactivated',
                    [
                        'employee_id' => $id,
                        'is_active' => false,
                        'pin_configured' => $existing['pin_hash'] !== null,
                        'email_configured' => $existing['email'] !== null,
                    ],
                    [
                        'employee_id' => $id,
                        'is_active' => true,
                        'pin_configured' => true,
                        'email_configured' => $email !== null,
                    ],
                );
                $this->db->commit();

                return ['id' => $id, 'reactivated' => true];
            }

            $insert = $this->db->prepare(
                'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
                 VALUES (:name, :designation, :email, :pin_hash, 1)'
            );
            try {
                $insert->execute([
                    ':name' => $name,
                    ':designation' => $designation,
                    ':email' => $email,
                    ':pin_hash' => $pinHash,
                ]);
            } catch (PDOException $e) {
                if ((string) $e->getCode() === '23000') {
                    throw new ApiException(409, 'An employee with this name and designation already exists');
                }
                throw $e;
            }
            $id = (int) $this->db->lastInsertId();
            $this->writeAdminActivity(
                $adminId,
                $id,
                'employee_created',
                null,
                ['employee_id' => $id, 'is_active' => true, 'pin_configured' => true, 'email_configured' => $email !== null],
            );
            $this->db->commit();

            return ['id' => $id, 'reactivated' => false];
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /** @param array<string, mixed> $data */
    public function setPin(array $data, int $adminId): void
    {
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);
        $pin = Validator::pin($data, 'pin', true);
        $hash = password_hash((string) $pin, PASSWORD_DEFAULT);

        $this->db->beginTransaction();
        try {
            $find = $this->db->prepare('SELECT id, pin_hash, email FROM employees WHERE id = :id AND is_active = 1 FOR UPDATE');
            $find->execute([':id' => $employeeId]);
            $employee = $find->fetch();
            if (!is_array($employee)) {
                throw new ApiException(404, 'Employee not found');
            }
            $hadPin = $employee['pin_hash'] !== null;
            $update = $this->db->prepare('UPDATE employees SET pin_hash = :pin_hash WHERE id = :id');
            $update->execute([':pin_hash' => $hash, ':id' => $employeeId]);
            $this->writeAdminActivity(
                $adminId,
                $employeeId,
                $hadPin ? 'employee_pin_changed' : 'employee_pin_set',
                ['employee_id' => $employeeId, 'pin_configured' => $hadPin, 'email_configured' => $employee['email'] !== null],
                ['employee_id' => $employeeId, 'pin_configured' => true, 'email_configured' => $employee['email'] !== null],
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    /** @param array<string, mixed> $data */
    public function deactivate(array $data, int $adminId): void
    {
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);

        // Soft delete keeps attendance history intact; deactivated employees
        // also lose their attendance PIN.
        $this->db->beginTransaction();
        try {
            $find = $this->db->prepare('SELECT id, pin_hash, email FROM employees WHERE id = :id AND is_active = 1 FOR UPDATE');
            $find->execute([':id' => $employeeId]);
            $employee = $find->fetch();
            if (!is_array($employee)) throw new ApiException(404, 'Employee not found');
            $update = $this->db->prepare('UPDATE employees SET is_active = 0, pin_hash = NULL WHERE id = :id');
            $update->execute([':id' => $employeeId]);
            $this->writeAdminActivity(
                $adminId,
                $employeeId,
                'employee_deactivated',
                [
                    'employee_id' => $employeeId,
                    'is_active' => true,
                    'pin_configured' => $employee['pin_hash'] !== null,
                    'email_configured' => $employee['email'] !== null,
                ],
                [
                    'employee_id' => $employeeId,
                    'is_active' => false,
                    'pin_configured' => false,
                    'email_configured' => $employee['email'] !== null,
                ],
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    /**
     * Import employees from an already decoded JSON array. Valid rows are
     * applied atomically; invalid rows are reported without raw DB errors.
     *
     * @param array<string, mixed> $data
     * @return array{imported: int, skipped: int, errors: list<string>}
     */
    public function import(array $data, int $adminId): array
    {
        if (!array_key_exists('employees', $data) || !is_array($data['employees']) || !array_is_list($data['employees'])) {
            throw new ApiException(400, 'Field employees must be an array', [
                'errors' => ['employees' => 'Field employees must be an array'],
            ]);
        }

        $rows = $data['employees'];
        if ($rows === [] || count($rows) > 1000) {
            throw new ApiException(400, 'Import must contain between 1 and 1000 employees', [
                'errors' => ['employees' => 'Import must contain between 1 and 1000 employees'],
            ]);
        }

        $find = $this->db->prepare(
            'SELECT id, is_active, pin_hash, email FROM employees WHERE employee_name = :name AND designation = :designation LIMIT 1 FOR UPDATE'
        );
        $insert = $this->db->prepare(
            'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
             VALUES (:name, :designation, :email, :pin_hash, 1)'
        );
        $update = $this->db->prepare(
            'UPDATE employees
             SET email = COALESCE(:email, email), pin_hash = COALESCE(:pin_hash, pin_hash)
             WHERE id = :id AND is_active = 1'
        );

        $imported = 0;
        $skipped = 0;
        $errors = [];
        $importChanges = [];

        $this->db->beginTransaction();
        try {
            foreach ($rows as $index => $row) {
                $rowNumber = $index + 1;
                if (!is_array($row)) {
                    $errors[] = "Row {$rowNumber}: invalid data format";
                    $skipped++;
                    continue;
                }

                try {
                    $name = Validator::requiredString($row, 'employee_name', 1, 255);
                    $designation = Validator::requiredString($row, 'designation', 1, 255);
                    $email = Validator::optionalEmail($row, 'email');
                    $pin = Validator::pin($row, 'pin', false);
                } catch (ApiException $e) {
                    $errors[] = "Row {$rowNumber}: " . $e->getMessage();
                    $skipped++;
                    continue;
                }

                $pinHash = $pin !== null ? password_hash($pin, PASSWORD_DEFAULT) : null;

                try {
                    $find->execute([':name' => $name, ':designation' => $designation]);
                    $existing = $find->fetch();

                    if (is_array($existing)) {
                        if ((int) $existing['is_active'] !== 1) {
                            $errors[] = "Row {$rowNumber}: an inactive employee with this name and designation already exists";
                            $skipped++;
                            continue;
                        }

                        $update->execute([
                            ':email' => $email,
                            ':pin_hash' => $pinHash,
                            ':id' => (int) $existing['id'],
                        ]);
                        $id = (int) $existing['id'];
                        $importChanges[] = [
                            'employee_id' => $id,
                            'before' => [
                                'is_active' => true,
                                'pin_configured' => $existing['pin_hash'] !== null,
                                'email_configured' => $existing['email'] !== null,
                            ],
                            'after' => [
                                'is_active' => true,
                                'pin_configured' => $pinHash !== null || $existing['pin_hash'] !== null,
                                'email_configured' => ($email ?? $existing['email']) !== null,
                                'email_changed' => $email !== null && $email !== $existing['email'],
                            ],
                        ];
                        $imported++;
                        continue;
                    }

                    if ($pinHash === null) {
                        $errors[] = "Row {$rowNumber}: a 6-digit PIN is required for new employees";
                        $skipped++;
                        continue;
                    }

                    $insert->execute([
                        ':name' => $name,
                        ':designation' => $designation,
                        ':email' => $email,
                        ':pin_hash' => $pinHash,
                    ]);
                    $importChanges[] = [
                        'employee_id' => (int) $this->db->lastInsertId(),
                        'before' => null,
                        'after' => [
                            'is_active' => true,
                            'pin_configured' => true,
                            'email_configured' => $email !== null,
                            'email_changed' => $email !== null,
                        ],
                    ];
                    $imported++;
                } catch (PDOException $e) {
                    if ((string) $e->getCode() !== '23000') {
                        throw $e;
                    }
                    $errors[] = "Row {$rowNumber}: duplicate or conflicting employee record";
                    $skipped++;
                }
            }

            $this->writeAdminActivity(
                $adminId,
                null,
                'employees_imported',
                ['employees' => array_map(
                    static fn (array $change): array => [
                        'employee_id' => $change['employee_id'],
                        'values' => $change['before'],
                    ],
                    $importChanges
                )],
                [
                    'imported' => $imported,
                    'skipped' => $skipped,
                    'employees' => array_map(
                        static fn (array $change): array => [
                            'employee_id' => $change['employee_id'],
                            'values' => $change['after'],
                        ],
                        $importChanges
                    ),
                ],
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }

        return [
            'imported' => $imported,
            'skipped' => $skipped,
            'errors' => $errors,
        ];
    }

    /** @param array<string, mixed>|null $before @param array<string, mixed>|null $after */
    private function writeAdminActivity(
        int $adminId,
        ?int $employeeId,
        string $operation,
        ?array $before,
        ?array $after,
    ): void {
        $stmt = $this->db->prepare(
            'INSERT INTO admin_activity_log
                (admin_id, entity_type, entity_id, operation, changed_at, before_values, after_values)
             VALUES (:admin_id, :entity_type, :entity_id, :operation, :changed_at, :before_values, :after_values)'
        );
        $stmt->execute([
            ':admin_id' => $adminId,
            ':entity_type' => $employeeId === null ? 'employee_import' : 'employee',
            ':entity_id' => $employeeId,
            ':operation' => $operation,
            ':changed_at' => date('Y-m-d H:i:s'),
            ':before_values' => $before === null ? null : json_encode($before, JSON_THROW_ON_ERROR),
            ':after_values' => $after === null ? null : json_encode($after, JSON_THROW_ON_ERROR),
        ]);
    }
}
