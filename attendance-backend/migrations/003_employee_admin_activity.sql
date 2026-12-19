-- Application-level accountability for administrator-managed employee changes.
-- No email, PIN, PIN hash, employee name, or import row contents are stored.

CREATE TABLE admin_activity_log (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
