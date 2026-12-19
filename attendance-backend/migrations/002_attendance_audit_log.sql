-- Add an application-level audit trail for administrator-managed attendance.
-- This does not make records tamper-proof; database administrators can alter it.

CREATE TABLE attendance_audit_log (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
