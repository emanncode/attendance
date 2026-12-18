-- Migration 001: security hardening
--
-- Applies to the legacy schema in tests/fixtures/legacy_schema.sql (the schema
-- shipped in database.sql before this change). Run it once, against the target
-- database, with that database already selected:
--
--   mysql -h 127.0.0.1 -u <user> -p attendance_db \
--     < migrations/001_security_hardening.sql
--
-- This file deliberately contains no CREATE DATABASE and no USE statement.
-- It requires MySQL 8.0.16 or newer so that CHECK constraints are enforced.
--
-- DDL statements in MySQL auto-commit. There is no transaction around this
-- file. Take a verified backup first and read migrations/README.md before
-- running it. The preflight guard below aborts before any DDL if legacy data
-- cannot satisfy the new constraints.
--
-- Ordering matters:
--   1. preflight guard (no changes on failure)
--   2. add employees columns
--   3. add nullable attendance.employee_id and new nullable attendance columns
--   4. backfill employee_id by exact employee_name + designation
--   5. add attendance unique/FK/CHECK constraints after the backfill
--   6. clear and drop legacy admin_users tokens (forces re-login)
--   7. create admin_sessions and rate_limits
--
-- Attendance rows whose employee_name + designation does not match an employee
-- keep employee_id = NULL. The FK allows NULL and the unique key allows
-- multiple NULLs, so those legacy rows survive unchanged.

DROP PROCEDURE IF EXISTS assert_attendance_migration_preflight;

DELIMITER $$

CREATE PROCEDURE assert_attendance_migration_preflight()
BEGIN
    DECLARE duplicate_count INT DEFAULT 0;
    DECLARE invalid_coordinate_count INT DEFAULT 0;
    DECLARE invalid_time_count INT DEFAULT 0;

    -- Duplicates that would violate uq_attendance_employee_date. Only pairs
    -- that will resolve to an employee matter; unmatched pairs stay NULL.
    SELECT COUNT(*) INTO duplicate_count
    FROM (
        SELECT a.employee_name, a.designation, a.date
        FROM attendance a
        JOIN employees e
          ON e.employee_name = a.employee_name
         AND e.designation = a.designation
        GROUP BY a.employee_name, a.designation, a.date
        HAVING COUNT(*) > 1
    ) AS duplicates;

    IF duplicate_count > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Migration aborted: duplicate attendance for same employee and date. See migrations/README.md.';
    END IF;

    SELECT COUNT(*) INTO invalid_coordinate_count
    FROM attendance
    WHERE (check_in_lat IS NOT NULL AND (check_in_lat < -90 OR check_in_lat > 90))
       OR (check_in_lng IS NOT NULL AND (check_in_lng < -180 OR check_in_lng > 180))
       OR (check_out_lat IS NOT NULL AND (check_out_lat < -90 OR check_out_lat > 90))
       OR (check_out_lng IS NOT NULL AND (check_out_lng < -180 OR check_out_lng > 180));

    IF invalid_coordinate_count > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Migration aborted: out-of-range attendance coordinates. See migrations/README.md.';
    END IF;

    SELECT COUNT(*) INTO invalid_time_count
    FROM attendance
    WHERE check_out_time IS NOT NULL
      AND check_out_time <= check_in_time;

    IF invalid_time_count > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Migration aborted: check_out_time is not after check_in_time. See migrations/README.md.';
    END IF;
END$$

DELIMITER ;

CALL assert_attendance_migration_preflight();

DROP PROCEDURE assert_attendance_migration_preflight;

-- Employees: PIN login support, activation flag, and updated timestamp.
ALTER TABLE employees
    ADD COLUMN pin_hash VARCHAR(255) NULL AFTER email,
    ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER pin_hash,
    ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
    ADD INDEX idx_employees_active_name (is_active, employee_name);

-- Attendance: link to employees, allow manual records without geolocation,
-- and store browser accuracy and capture timestamps.
ALTER TABLE attendance
    ADD COLUMN employee_id INT NULL AFTER id,
    ADD COLUMN check_in_accuracy_m DECIMAL(8, 2) NULL AFTER check_out_lng,
    ADD COLUMN check_out_accuracy_m DECIMAL(8, 2) NULL AFTER check_in_accuracy_m,
    ADD COLUMN check_in_captured_at DATETIME NULL AFTER check_out_accuracy_m,
    ADD COLUMN check_out_captured_at DATETIME NULL AFTER check_in_captured_at,
    MODIFY COLUMN check_in_lat DECIMAL(10, 8) NULL,
    MODIFY COLUMN check_in_lng DECIMAL(11, 8) NULL;

-- Backfill only exact employee_name + designation matches. The unique key
-- unique_employee_designation guarantees at most one match. Comparison uses
-- the column collation, which is case-insensitive on the default
-- utf8mb4_0900_ai_ci collation and matches how the application looks rows up.
-- Rows without a match remain NULL on purpose; they are reported, never
-- deleted.
UPDATE attendance a
JOIN employees e
  ON e.employee_name = a.employee_name
 AND e.designation = a.designation
SET a.employee_id = e.id
WHERE a.employee_id IS NULL;

-- Constraints are added after the backfill. The preflight guard already
-- verified that the existing rows satisfy the unique key, coordinate ranges,
-- and check-out ordering.
ALTER TABLE attendance
    ADD UNIQUE KEY uq_attendance_employee_date (employee_id, date),
    ADD INDEX idx_attendance_employee_checkout (employee_id, check_out_time),
    ADD CONSTRAINT fk_attendance_employee
        FOREIGN KEY (employee_id) REFERENCES employees (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    ADD CONSTRAINT chk_attendance_check_in_lat
        CHECK (check_in_lat IS NULL OR (check_in_lat BETWEEN -90 AND 90)),
    ADD CONSTRAINT chk_attendance_check_in_lng
        CHECK (check_in_lng IS NULL OR (check_in_lng BETWEEN -180 AND 180)),
    ADD CONSTRAINT chk_attendance_check_out_lat
        CHECK (check_out_lat IS NULL OR (check_out_lat BETWEEN -90 AND 90)),
    ADD CONSTRAINT chk_attendance_check_out_lng
        CHECK (check_out_lng IS NULL OR (check_out_lng BETWEEN -180 AND 180)),
    ADD CONSTRAINT chk_attendance_check_in_accuracy
        CHECK (check_in_accuracy_m IS NULL OR check_in_accuracy_m >= 0),
    ADD CONSTRAINT chk_attendance_check_out_accuracy
        CHECK (check_out_accuracy_m IS NULL OR check_out_accuracy_m >= 0),
    ADD CONSTRAINT chk_attendance_check_out_after_check_in
        CHECK (check_out_time IS NULL OR check_out_time > check_in_time);

-- Legacy plaintext bearer tokens are no longer used. Clear them before
-- dropping the columns so no stale value can be read by old code. Admins must
-- log in again after the new backend code is deployed.
UPDATE admin_users
SET token = NULL,
    token_expiry = NULL;

ALTER TABLE admin_users
    DROP COLUMN token,
    DROP COLUMN token_expiry;

CREATE TABLE admin_sessions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL,
    csrf_token CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL,
    last_seen_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(255) NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_admin_sessions_token_hash (token_hash),
    INDEX idx_admin_sessions_admin (admin_id),
    INDEX idx_admin_sessions_expiry (expires_at),
    CONSTRAINT fk_admin_sessions_admin
        FOREIGN KEY (admin_id) REFERENCES admin_users (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

CREATE TABLE rate_limits (
    scope VARCHAR(32) NOT NULL,
    identifier_hash CHAR(64) NOT NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    window_started_at DATETIME NOT NULL,
    PRIMARY KEY (scope, identifier_hash)
);
