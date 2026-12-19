# Rouvoo Attendance Management System

This full-stack attendance application was developed during my Frontend Developer Internship at Rouvoo Akure, and I contributed to both frontend and backend implementation. The repository combines the original frontend and backend repositories while preserving their Git histories.

## Applications

- [`attendance-system/`](attendance-system/) — React 19, TypeScript, Vite, Tailwind CSS, and the employee and administrator interfaces.
- [`attendance-backend/`](attendance-backend/) — PHP REST API, MySQL schema, session authentication, and attendance business logic.
- [`docs/`](docs/) — project knowledge pointers and engineering notes.

The browser submits device-reported location. This supports attendance policy checks but is not cryptographic proof of a person's physical location.

Administrator attendance changes are captured in an application-level audit log beginning with migration 002. Employee creation/reactivation, deactivation, PIN changes, and imports are captured beginning with migration 003. See the backend migration guide for snapshot scope, backup, and rollback guidance.

## Local development

### Backend

1. Install PHP 8.2+, Composer, MySQL 8.0.16+, and the PHP `pdo_mysql` and `mbstring` extensions.
2. In `attendance-backend/`, copy `.env.example` to `.env` and set local database values. Keep `.env` private.
3. Create a local database and import `attendance-backend/database.sql` into a new, empty installation. For an existing legacy installation, follow [`attendance-backend/migrations/README.md`](attendance-backend/migrations/README.md) instead; do not import the fresh-install schema over an existing database.
4. Run `composer install`, then start the local API with `./serve.sh` from `attendance-backend/`.

### Frontend

1. In `attendance-system/`, copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL` to the API URL (the local default is `http://localhost:8000`).
2. Run `npm ci`, then `npm run dev`.

### Checks

- Frontend: from `attendance-system/`, run `npm test`, `npm run build`, and `npm run lint`.
- Backend: from `attendance-backend/`, run `composer test` and `composer check:syntax`.

The backend PHPUnit tests use synthetic data and do not connect to a database or send email. Database-backed integration scripts under `attendance-backend/tests/integration/` verify fresh/legacy schema setup, migrations, rate limiting, concurrent attendance submissions, attendance flows, notification failure isolation, admin session/CSRF middleware, employee audit privacy, and synthetic performance measurements. GitHub Actions runs them against an ephemeral MySQL service with synthetic data and no outbound mail.

## Configuration and deployment

See each application's README and `.env.example`. Deploy the backend with `attendance-backend/public/` as the web document root. Do not serve the repository root, `src/`, `migrations/`, `.env`, or dependency metadata from the web server. Configure HTTPS, the production frontend origin, secure session cookies, database access, and notification settings for the deployment environment.

The public repository preserves the imported source histories. Confirm Rouvoo's permission to publish internship-developed source code before treating publication as cleared.
