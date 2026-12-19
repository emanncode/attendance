-- Rouvoo Attendance - fresh-install schema.
--
-- Use this file only for a new, empty installation. It creates the final
-- hardened schema directly. Existing installations must run
-- migrations/001_security_hardening.sql instead; CREATE TABLE IF NOT EXISTS
-- would silently leave old tables untouched.
--
-- Requires MySQL 8.0.16 or newer so that CHECK constraints are enforced.

CREATE DATABASE IF NOT EXISTS attendance_db;

USE attendance_db;

CREATE TABLE
  IF NOT EXISTS employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    email VARCHAR(255) NULL,
    pin_hash VARCHAR(255) NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_designation (employee_name, designation),
    INDEX idx_employees_active_name (is_active, employee_name)
  );

CREATE TABLE
  IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_id INT NULL,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    check_in_time DATETIME NOT NULL,
    check_out_time DATETIME NULL,
    check_in_lat DECIMAL(10, 8) NULL,
    check_in_lng DECIMAL(11, 8) NULL,
    check_out_lat DECIMAL(10, 8) NULL,
    check_out_lng DECIMAL(11, 8) NULL,
    check_in_accuracy_m DECIMAL(8, 2) NULL,
    check_out_accuracy_m DECIMAL(8, 2) NULL,
    check_in_captured_at DATETIME NULL,
    check_out_captured_at DATETIME NULL,
    date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_date (date),
    INDEX idx_employee (employee_name),
    INDEX idx_date_employee (date, employee_name),
    UNIQUE KEY uq_attendance_employee_date (employee_id, date),
    INDEX idx_attendance_employee_checkout (employee_id, check_out_time),
    CONSTRAINT fk_attendance_employee
      FOREIGN KEY (employee_id) REFERENCES employees (id)
      ON DELETE RESTRICT
      ON UPDATE CASCADE,
    CONSTRAINT chk_attendance_check_in_lat
      CHECK (check_in_lat IS NULL OR (check_in_lat BETWEEN -90 AND 90)),
    CONSTRAINT chk_attendance_check_in_lng
      CHECK (check_in_lng IS NULL OR (check_in_lng BETWEEN -180 AND 180)),
    CONSTRAINT chk_attendance_check_out_lat
      CHECK (check_out_lat IS NULL OR (check_out_lat BETWEEN -90 AND 90)),
    CONSTRAINT chk_attendance_check_out_lng
      CHECK (check_out_lng IS NULL OR (check_out_lng BETWEEN -180 AND 180)),
    CONSTRAINT chk_attendance_check_in_accuracy
      CHECK (check_in_accuracy_m IS NULL OR check_in_accuracy_m >= 0),
    CONSTRAINT chk_attendance_check_out_accuracy
      CHECK (check_out_accuracy_m IS NULL OR check_out_accuracy_m >= 0),
    CONSTRAINT chk_attendance_check_out_after_check_in
      CHECK (check_out_time IS NULL OR check_out_time > check_in_time)
  );

CREATE TABLE
  IF NOT EXISTS admin_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

CREATE TABLE
  IF NOT EXISTS admin_sessions (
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

CREATE TABLE
  IF NOT EXISTS rate_limits (
    scope VARCHAR(32) NOT NULL,
    identifier_hash CHAR(64) NOT NULL,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    window_started_at DATETIME NOT NULL,
    PRIMARY KEY (scope, identifier_hash)
  );

CREATE TABLE
  IF NOT EXISTS attendance_audit_log (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    attendance_id INT NOT NULL,
    admin_id INT NOT NULL,
    operation VARCHAR(16) NOT NULL,
    changed_at DATETIME NOT NULL,
    reason VARCHAR(1000) NULL,
    before_values JSON NULL,
    after_values JSON NULL,
    PRIMARY KEY (id),
    INDEX idx_attendance_audit_record (attendance_id, changed_at, id),
    INDEX idx_attendance_audit_admin (admin_id, changed_at),
    CONSTRAINT fk_attendance_audit_admin
      FOREIGN KEY (admin_id) REFERENCES admin_users (id)
      ON DELETE RESTRICT
      ON UPDATE CASCADE,
    CONSTRAINT chk_attendance_audit_operation
      CHECK (operation IN ('created', 'updated', 'deleted'))
  );

CREATE TABLE
  IF NOT EXISTS admin_activity_log (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_id INT NOT NULL,
    entity_type VARCHAR(24) NOT NULL,
    entity_id INT NULL,
    operation VARCHAR(32) NOT NULL,
    changed_at DATETIME NOT NULL,
    before_values JSON NULL,
    after_values JSON NULL,
    PRIMARY KEY (id),
    INDEX idx_admin_activity_entity (entity_type, entity_id, changed_at, id),
    INDEX idx_admin_activity_admin (admin_id, changed_at),
    CONSTRAINT fk_admin_activity_admin
      FOREIGN KEY (admin_id) REFERENCES admin_users (id)
      ON DELETE RESTRICT
      ON UPDATE CASCADE,
    CONSTRAINT chk_admin_activity_entity_type
      CHECK (entity_type IN ('employee', 'employee_import')),
    CONSTRAINT chk_admin_activity_operation
      CHECK (operation IN (
        'employee_created',
        'employee_reactivated',
        'employee_deactivated',
        'employee_pin_set',
        'employee_pin_changed',
        'employees_imported'
      ))
  );

-- Create the first admin user with your own strong password after importing this schema:
--   php -r "echo password_hash('your_strong_password', PASSWORD_DEFAULT), PHP_EOL;"
--   INSERT INTO admin_users (username, password) VALUES ('admin', '<paste_generated_hash>');
