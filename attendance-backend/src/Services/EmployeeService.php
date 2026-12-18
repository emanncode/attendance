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
    public function add(array $data): array
    {
        $name = Validator::requiredString($data, 'employee_name', 1, 255);
        $designation = Validator::requiredString($data, 'designation', 1, 255);
        $email = Validator::optionalEmail($data, 'email');
        $pin = Validator::pin($data, 'pin', true);
        $pinHash = password_hash((string) $pin, PASSWORD_DEFAULT);

        $this->db->beginTransaction();
        try {
            $find = $this->db->prepare(
                'SELECT id, is_active FROM employees WHERE employee_name = :name AND designation = :designation LIMIT 1 FOR UPDATE'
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
                $this->db->commit();

                return ['id' => $id, 'reactivated' => true];
            }

            $insert = $this->db->prepare(
                'INSERT INTO employees (employee_name, designation, email, pin_hash, is_active)
                 VALUES (:name, :designation, :email, :pin_hash, 1)'
            );
            $insert->execute([
                ':name' => $name,
                ':designation' => $designation,
                ':email' => $email,
                ':pin_hash' => $pinHash,
            ]);
            $id = (int) $this->db->lastInsertId();
            $this->db->commit();

            return ['id' => $id, 'reactivated' => false];
        } catch (PDOException $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ((string) $e->getCode() === '23000') {
                throw new ApiException(409, 'An employee with this name and designation already exists');
            }
            throw $e;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    /** @param array<string, mixed> $data */
    public function setPin(array $data): void
    {
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);
        $pin = Validator::pin($data, 'pin', true);
        $hash = password_hash((string) $pin, PASSWORD_DEFAULT);

        $stmt = $this->db->prepare('UPDATE employees SET pin_hash = :pin_hash WHERE id = :id AND is_active = 1');
        $stmt->execute([
            ':pin_hash' => $hash,
            ':id' => $employeeId,
        ]);

        if ($stmt->rowCount() === 0) {
            throw new ApiException(404, 'Employee not found');
        }
    }

    /** @param array<string, mixed> $data */
    public function deactivate(array $data): void
    {
        $employeeId = Validator::requiredInt($data, 'employee_id', 1);

        // Soft delete keeps attendance history intact; deactivated employees
        // also lose their attendance PIN.
        $stmt = $this->db->prepare(
            'UPDATE employees SET is_active = 0, pin_hash = NULL WHERE id = :id AND is_active = 1'
        );
        $stmt->execute([':id' => $employeeId]);

        if ($stmt->rowCount() === 0) {
            throw new ApiException(404, 'Employee not found');
        }
    }

    /**
     * Import employees from an already decoded JSON array. Valid rows are
     * applied atomically; invalid rows are reported without raw DB errors.
     *
     * @param array<string, mixed> $data
     * @return array{imported: int, skipped: int, errors: list<string>}
     */
    public function import(array $data): array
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
            'SELECT id, is_active FROM employees WHERE employee_name = :name AND designation = :designation LIMIT 1 FOR UPDATE'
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
                    $imported++;
                } catch (PDOException $e) {
                    if ((string) $e->getCode() !== '23000') {
                        throw $e;
                    }
                    $errors[] = "Row {$rowNumber}: duplicate or conflicting employee record";
                    $skipped++;
                }
            }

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
}
