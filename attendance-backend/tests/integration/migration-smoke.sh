#!/usr/bin/env bash
set -euo pipefail

if [[ "${GITHUB_ACTIONS:-}" != "true" ]]; then
  echo "This script is restricted to an ephemeral GitHub Actions MySQL service." >&2
  exit 2
fi

: "${MYSQL_HOST:?MYSQL_HOST is required}"
: "${MYSQL_PORT:?MYSQL_PORT is required}"
: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
export MYSQL_PWD="$MYSQL_PASSWORD"

mysql_args=(--protocol=tcp --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" --batch --skip-column-names)
mysql_exec() { mysql "${mysql_args[@]}" "$@"; }
root="$(cd "$(dirname "$0")/../.." && pwd)"

mysql_exec < "$root/database.sql"
fresh_constraints="$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema='attendance_db' AND table_name='attendance' AND constraint_type IN ('FOREIGN KEY','UNIQUE','CHECK')")"
[[ "$fresh_constraints" -ge 8 ]]
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='attendance_db' AND table_name='admin_activity_log'")" == "1" ]]

mysql_exec -e 'DROP DATABASE IF EXISTS attendance_ci_legacy'
mysql_exec -e 'CREATE DATABASE attendance_ci_legacy CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci'
mysql_exec attendance_ci_legacy < "$root/tests/fixtures/legacy_schema.sql"
mysql_exec attendance_ci_legacy <<'SQL'
INSERT INTO employees (employee_name, designation, email) VALUES ('Synthetic Employee', 'QA', 'synthetic@example.test');
INSERT INTO attendance (employee_name, designation, check_in_time, check_out_time, check_in_lat, check_in_lng, check_out_lat, check_out_lng, date)
VALUES
  ('Synthetic Employee', 'QA', '2026-06-15 09:00:00', NULL, 6.5, 3.3, NULL, NULL, '2026-06-15'),
  ('Unmatched Legacy', 'QA', '2026-06-15 09:10:00', NULL, 6.5, 3.3, NULL, NULL, '2026-06-15');
INSERT INTO admin_users (username, password, token, token_expiry) VALUES ('synthetic-admin', 'hash', 'legacy-token', '2026-12-31 00:00:00');
SQL
mysql_exec attendance_ci_legacy < "$root/migrations/001_security_hardening.sql"
[[ "$(mysql_exec attendance_ci_legacy -e 'SELECT COUNT(*) FROM attendance')" == "2" ]]
[[ "$(mysql_exec attendance_ci_legacy -e 'SELECT COUNT(*) FROM attendance WHERE employee_id IS NOT NULL')" == "1" ]]
[[ "$(mysql_exec attendance_ci_legacy -e 'SELECT COUNT(*) FROM attendance WHERE employee_id IS NULL')" == "1" ]]
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='attendance_ci_legacy' AND table_name='admin_users' AND column_name IN ('token','token_expiry')")" == "0" ]]
mysql_exec attendance_ci_legacy < "$root/migrations/002_attendance_audit_log.sql"
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='attendance_ci_legacy' AND table_name='attendance_audit_log'")" == "1" ]]
mysql_exec attendance_ci_legacy < "$root/migrations/003_employee_admin_activity.sql"
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='attendance_ci_legacy' AND table_name='admin_activity_log'")" == "1" ]]
[[ "$(mysql_exec attendance_ci_legacy -e 'SELECT COUNT(*) FROM attendance')" == "2" ]]
[[ "$(mysql_exec attendance_ci_legacy -e 'SELECT COUNT(*) FROM attendance_audit_log')" == "0" ]]

mysql_exec -e 'DROP DATABASE IF EXISTS attendance_ci_invalid'
mysql_exec -e 'CREATE DATABASE attendance_ci_invalid CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci'
mysql_exec attendance_ci_invalid < "$root/tests/fixtures/legacy_schema.sql"
mysql_exec attendance_ci_invalid <<'SQL'
INSERT INTO employees (employee_name, designation) VALUES ('Duplicate Employee', 'QA');
INSERT INTO attendance (employee_name, designation, check_in_time, check_out_time, check_in_lat, check_in_lng, check_out_lat, check_out_lng, date)
VALUES
  ('Duplicate Employee', 'QA', '2026-06-15 09:00:00', NULL, 6.5, 3.3, NULL, NULL, '2026-06-15'),
  ('Duplicate Employee', 'QA', '2026-06-15 09:05:00', NULL, 6.5, 3.3, NULL, NULL, '2026-06-15');
SQL
if mysql_exec attendance_ci_invalid < "$root/migrations/001_security_hardening.sql" >/dev/null 2>&1; then
  echo "Migration unexpectedly accepted duplicate legacy attendance." >&2
  exit 1
fi
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='attendance_ci_invalid' AND table_name='employees' AND column_name='pin_hash'")" == "0" ]]
[[ "$(mysql_exec -e "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='attendance_ci_invalid' AND table_name='attendance' AND column_name='employee_id'")" == "0" ]]

echo "Fresh schema, successful migration, data preservation, and preflight failure checks passed."
