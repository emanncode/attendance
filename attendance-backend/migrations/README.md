# Database migrations

Migrations in this directory upgrade an existing database in place. They are
written for MySQL 8.0.16 or newer, where `CHECK` constraints are enforced.
Each migration targets its stated starting schema and is intended to be run
**once**; it is not idempotent.

- **New installation:** import `../database.sql`. Do not run migrations.
- **Existing installation (legacy `database.sql`):** follow this runbook and
  apply `001_security_hardening.sql`, then `002_attendance_audit_log.sql`.

`001_security_hardening.sql` deliberately contains no `CREATE DATABASE` or
`USE` statement. Select the target database on the command line, never rely on
a default. It changes three existing tables, adds `admin_sessions` and
`rate_limits`, and preserves every employee, attendance, and admin row.

`002_attendance_audit_log.sql` adds the administrator attendance change history.
It is separate so installations that already ran migration 001 can apply it
without repeating that migration. Back up before each migration.

## What migration 001 changes

| Table | Change |
| --- | --- |
| `employees` | Add `pin_hash` (nullable), `is_active` (default 1), `updated_at`, and index `idx_employees_active_name`. Existing rows get `is_active = 1`, `pin_hash = NULL`, and `updated_at` set to the migration time; PIN login stays disabled until a hash is set. |
| `attendance` | Add nullable `employee_id`, `check_in_accuracy_m`, `check_out_accuracy_m`, `check_in_captured_at`, `check_out_captured_at`. Make `check_in_lat` and `check_in_lng` nullable for manual admin records. Backfill `employee_id` by exact `employee_name` + `designation`. Add unique key `uq_attendance_employee_date (employee_id, date)`, index `idx_attendance_employee_checkout`, FK `fk_attendance_employee` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`), and `CHECK` constraints for coordinate ranges, non-negative accuracy, and check-out ordering. Existing indexes are kept. |
| `admin_users` | Clear legacy plaintext `token` and `token_expiry` to `NULL`, then drop both columns. Admins must log in again. |
| `admin_sessions` | New table, created empty. |
| `rate_limits` | New table, created empty. |

## What migration 002 changes

It creates `attendance_audit_log`. Entries are written in the same database
transaction as administrator-created, updated, or deleted attendance records.
They retain the acting admin ID, operation, timestamp, optional reason, and
before/after JSON containing only employee ID, date, and check-in/check-out
times. Existing records are not backfilled; the audit starts when migration
002 is applied. The foreign key preserves the admin identity referenced by an
entry. This application-level append-only behavior is not tamper-proof against
database administrators or direct database writes.

Attendance rows whose `employee_name` + `designation` does not match an
employee keep `employee_id = NULL`. This is intentional: the foreign key allows
`NULL`, the unique key allows multiple `NULL`s, and those records survive
unchanged. The migration never deletes or rewrites attendance records, and it
never guesses an employee match.

### Why it runs in this order

MySQL DDL auto-commits, so the preflight guard runs first and aborts before
any DDL if the legacy data would violate a new constraint. Nullable columns
are added, then `employee_id` is backfilled, then the unique key, foreign key,
and `CHECK` constraints are added so that validation sees the backfilled data.
Legacy tokens are cleared before the columns are dropped so no stale token
value can be read. The new tables are created last.

## 1. Back up first

Take a verified backup and confirm it exists before running the migration:

```bash
mysqldump --single-transaction --routines --triggers \
  -h 127.0.0.1 -u <user> -p attendance_db \
  > attendance_db_pre_001_$(date +%Y%m%d%H%M%S).sql
```

Confirm MySQL version (must be 8.0.16+):

```sql
SELECT VERSION();
```

## 2. Preflight queries

Run these against the database before the migration and keep the output.
Migration 001 repeats the three blocking checks inside a stored-procedure
guard and aborts with `SQLSTATE 45000` before any DDL if one fails; the manual
queries below give you the actual offending rows. Resolve every blocking row
first, then rerun the migration.

### 2.1 Blocking: duplicate attendance for the same employee and date

Rows that map to the same employee on the same `date` make
`uq_attendance_employee_date` fail. Rows that do not match any employee stay
`NULL` and do not conflict.

```sql
SELECT a.employee_name, a.designation, a.date, COUNT(*) AS row_count
FROM attendance a
JOIN employees e
  ON e.employee_name = a.employee_name
 AND e.designation = a.designation
GROUP BY a.employee_name, a.designation, a.date
HAVING COUNT(*) > 1;
```

Do not delete the records. Review each group and decide which row is the
canonical record (for example, merge details into the row with the earliest
`check_in_time`), then archive the other rows in the same transaction before
removing them from `attendance`:

```sql
-- Run BEFORE the migration, while attendance still has the legacy columns.
CREATE TABLE attendance_duplicates_archive LIKE attendance;

START TRANSACTION;
-- Replace the IDs with the rows you reviewed and decided to archive.
INSERT INTO attendance_duplicates_archive
SELECT * FROM attendance WHERE id IN (/* duplicate ids to archive */);
-- Verify the archive rows, then remove only those archived IDs.
DELETE FROM attendance WHERE id IN (/* same duplicate ids */);
COMMIT;
```

If merging means changing a canonical row, make that change explicitly and
record why. Never drop an attendance row without an archived copy.

### 2.2 Blocking: out-of-range coordinates

```sql
SELECT id, employee_name, date,
       check_in_lat, check_in_lng, check_out_lat, check_out_lng
FROM attendance
WHERE (check_in_lat IS NOT NULL AND (check_in_lat < -90 OR check_in_lat > 90))
   OR (check_in_lng IS NOT NULL AND (check_in_lng < -180 OR check_in_lng > 180))
   OR (check_out_lat IS NOT NULL AND (check_out_lat < -90 OR check_out_lat > 90))
   OR (check_out_lng IS NOT NULL AND (check_out_lng < -180 OR check_out_lng > 180));
```

Latitude must be between -90 and 90, longitude between -180 and 180. Correct
a value only when you have evidence of the true location. Otherwise set the
invalid value to `NULL`; after this migration `NULL` means "no geolocation
recorded" (for example, a manual admin record) and is honest. Do not invent
coordinates.

### 2.3 Blocking: check-out not after check-in

```sql
SELECT id, employee_name, date, check_in_time, check_out_time
FROM attendance
WHERE check_out_time IS NOT NULL
  AND check_out_time <= check_in_time;
```

Correct the times only from a verified attendance record. If the check-out is
unknown, set `check_out_time` to `NULL`; note that this leaves the record open
(the API treats an open record as eligible for check-out), so record the
decision.

### 2.4 Informational: attendance rows with no matching employee

These rows are allowed and survive with `employee_id = NULL`. No action is
required before the migration.

```sql
SELECT a.id, a.employee_name, a.designation, a.date
FROM attendance a
LEFT JOIN employees e
  ON e.employee_name = a.employee_name
 AND e.designation = a.designation
WHERE e.id IS NULL;
```

Do not add a fake employee to make a row match. If a matching employee record
is genuinely missing, creating it later does not link existing rows
automatically. Verify the link, then set `employee_id` for that row manually
(or run only the backfill `UPDATE` from the migration). Do not re-run the whole
migration, which is designed to run once. After the migration, the same query
lists rows left unlinked.

### 2.5 Informational: row counts before migrating

```sql
SELECT 'employees' AS table_name, COUNT(*) AS row_count FROM employees
UNION ALL SELECT 'attendance', COUNT(*) FROM attendance
UNION ALL SELECT 'admin_users', COUNT(*) FROM admin_users;
```

## 3. Run the migration

Schedule a short maintenance window. The migration drops the legacy token
columns, which breaks the old backend auth code immediately, and the new
backend expects `admin_sessions`. Deploy the hardened backend code in the
same window (migration, then code, or code and migration back to back) and
expect admins to log in again.

```bash
mysql -h 127.0.0.1 -u <user> -p attendance_db \
  < migrations/001_security_hardening.sql
mysql -h 127.0.0.1 -u <user> -p attendance_db \
  < migrations/002_attendance_audit_log.sql
```

If migration 001 was already applied, run only migration 002 after taking a
verified backup.

If the preflight guard aborts, no schema changes were made. Fix the reported
data condition and run the file again. The guard is a temporary stored
procedure so it can raise a clear error; a failed run leaves that one helper
procedure behind, and the next run drops it automatically. It does not touch
application tables. If the guard passes but a later DDL statement fails, the
file is partially applied because DDL auto-commits; restore the backup and
retry rather than rerunning blindly.

## 4. Verify after migrating

Replace expected counts with the numbers recorded in step 2.5.

```sql
SELECT 'employees' AS table_name, COUNT(*) AS row_count FROM employees
UNION ALL SELECT 'attendance', COUNT(*) FROM attendance
UNION ALL SELECT 'admin_users', COUNT(*) FROM admin_users;

-- Rows that stayed unlinked by design (includes legacy unmatched rows).
SELECT a.id, a.employee_name, a.designation, a.date
FROM attendance a
LEFT JOIN employees e ON e.id = a.employee_id
WHERE a.employee_id IS NULL;

SHOW CREATE TABLE employees;
SHOW CREATE TABLE attendance;
SHOW CREATE TABLE admin_users;
SHOW CREATE TABLE admin_sessions;
SHOW CREATE TABLE rate_limits;

SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE
FROM information_schema.TABLE_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('attendance', 'employees', 'admin_users', 'admin_sessions', 'rate_limits')
ORDER BY TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME;
```

Expected after success: all row counts unchanged; new attendance and admin
tables empty; `attendance.employee_id` populated for matching pairs and `NULL`
only for unmatched rows; no `token`/`token_expiry` columns on `admin_users`.

## Rollback

The supported rollback is restoring the backup. DDL auto-commits, so there is
no transaction to undo. Restoring discards every write made after the backup,
so do it during a maintenance window.

```bash
mysql -h 127.0.0.1 -u <user> -p attendance_db < attendance_db_pre_001_YYYYMMDDHHMMSS.sql
```

The dump restores `employees`, `attendance`, and `admin_users`, but not the
tables created by the migration. After restoring, drop them if they exist:

```sql
DROP TABLE IF EXISTS admin_sessions;
DROP TABLE IF EXISTS rate_limits;
```

A manual reverse-DDL rollback is possible (drop the new constraints, indexes,
columns, and tables; re-add `admin_users.token` and `token_expiry`), but the
cleared legacy tokens cannot be recovered, and session/rate-limit data written
after the migration would be discarded. Prefer the backup restore.
