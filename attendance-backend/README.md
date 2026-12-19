# Attendance API

PHP and MySQL REST API for the Rouvoo Attendance Management System. The project was developed during my Frontend Developer Internship at Rouvoo Akure as part of the combined frontend/backend application.

## Requirements

- PHP 8.2 or newer with `pdo_mysql` and `mbstring`.
- Composer.
- MySQL 8.0.16 or newer (the schema uses enforced `CHECK` constraints).

## Local setup

1. Copy `.env.example` to `.env` and set local database values. Email delivery is disabled in the example configuration.
2. For a new, empty database, import `database.sql`. For an existing database using the legacy schema, follow [`migrations/README.md`](migrations/README.md) and apply the documented migration only after its backup and preflight steps.
3. Run `composer install`.
4. Start the local server with `./serve.sh` from this directory. The API listens on `http://localhost:8000` by default.

Create the initial administrator by generating a password hash with PHP and inserting that hash into `admin_users`; never store a plaintext administrator password in the database.

## API

The public employee search returns only IDs, names, and designations. Employee attendance actions require an employee ID, six-digit PIN, and location payload. Administrator routes use an HttpOnly session cookie; state-changing requests also require the session CSRF token. See [`../docs/api.md`](../docs/api.md) for the route map.

Browser-submitted coordinates are client-reported values. Optional geofencing enforces configured distance and accuracy policies, but cannot prove physical location or prevent GPS spoofing.

## Verification

- `composer check:syntax` checks PHP files under `src/`, `public/`, and `tests/`.
- `composer test` runs isolated PHPUnit unit tests. These tests do not connect to a database, contact SMTP, or use employee records.
- GitHub Actions also runs the database-backed scripts in `tests/integration/` against an ephemeral MySQL service using synthetic records and a mock or disabled mail gateway. They cover fresh/legacy schema migration, rate limiting, attendance check-in/check-out and location policy, audit transactions, and admin session expiry/revocation/throttling. They refuse to run unless launched by that CI environment.

Administrator-created, edited, and deleted attendance records are recorded in `attendance_audit_log` with the administrator ID and limited before/after values. Fresh installations receive this table from `database.sql`; existing installations apply migration 002 after migration 001. The log starts at migration time and is not tamper-proof against direct database access.

The legacy schema fixture is synthetic and intended only for disposable migration tests. Do not load it into a real database. Do not run migrations against production without explicit review, backup, and authorization.

## Deployment

Set `attendance-backend/public/` as the web server document root. Keep `.env`, `src/`, `migrations/`, `vendor/`, and Composer metadata outside the publicly served path. Configure `APP_ENV=production`, HTTPS, a secure session cookie, an exact `ALLOWED_ORIGINS` list, and private production credentials. Keep email delivery disabled until SMTP values are configured and the deployment owner enables it.
