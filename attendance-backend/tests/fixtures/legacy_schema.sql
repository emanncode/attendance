-- Legacy schema fixture for migration testing.
--
-- This is the pre-hardening schema exactly as shipped in database.sql before
-- migration 001. It contains table definitions only: no CREATE DATABASE and no
-- USE statement. Load it into a disposable, empty test database, for example:
--
--   mysql -h 127.0.0.1 -P 3307 -u root test_db < tests/fixtures/legacy_schema.sql
--
-- Do not load this fixture into a production database.

CREATE TABLE
  IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    check_in_time DATETIME NOT NULL,
    check_out_time DATETIME NULL,
    check_in_lat DECIMAL(10, 8) NOT NULL,
    check_in_lng DECIMAL(11, 8) NOT NULL,
    check_out_lat DECIMAL(10, 8) NULL,
    check_out_lng DECIMAL(11, 8) NULL,
    date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_date (date),
    INDEX idx_employee (employee_name),
    INDEX idx_date_employee (date, employee_name)
  );

CREATE TABLE
  IF NOT EXISTS employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_designation (employee_name, designation)
  );

CREATE TABLE
  IF NOT EXISTS admin_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    token VARCHAR(64) NULL,
    token_expiry DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
