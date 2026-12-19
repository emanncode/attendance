# Rouvoo Attendance engineering audit — phase two

**Reviewed:** 2026-12-19
**Repository:** combined `attendance` monorepo
**Phase-two branch:** `codex/ec-124-phase2`
**Starting point:** hardening branch head `44e1544`, descendant of the requested `b3e3a9f` baseline
**Scope:** service coverage, audit history UI, employee accountability, performance, frontend integration/accessibility, migration and publication review

This audit separates source inspection, automated checks, synthetic load measurements, and deployment evidence. No deployment or production database access was performed.

## Phase-two changes

### Automated coverage

- The database integration workflow now exercises overnight check-out across midnight, eight simultaneous check-ins for one employee/day, employee creation/reactivation/deactivation, PIN set/change, import snapshots, audit rollback, and the real admin session/CSRF middleware.
- Existing integration coverage already exercises PIN authentication, check-in/check-out, duplicate/missing attendance operations, location/geofence handling, import validation, mocked notification failure, attendance audit correctness, and admin session expiry/revocation/throttling. Those tests were extended rather than replaced.
- Frontend tests now cover check-in/check-out validation and error feedback, location capture failures, keyboard employee search, protected navigation, employee load/deactivation states, and audit-history loading/empty/error/populated states.
- Local results: Vitest **28 passed**; PHPUnit **9 tests / 15 assertions passed**; PHP source and integration-script syntax checks passed; frontend TypeScript build and ESLint passed.
- Database-backed scripts are guarded to run only in GitHub Actions against its ephemeral MySQL service. Full CI result and those integration outcomes are pending the phase-two push.

### Attendance audit interface

- Each attendance row now has a read-only history action using the existing admin dialog and visual styles.
- It loads history on demand and shows operation, administrator username and ID, timestamp, correction reason, and previous/updated date and check-in/out values. Loading, empty, failed request, keyboard dialog dismissal, and session expiry handling are covered.
- No audit mutation controls are exposed. The API continues to return at most 100 newest changes for one attendance ID.
- The history begins at migration 002. Older actions cannot be reconstructed from current records.

### Employee accountability and migration 003

- Added `admin_activity_log` in `migrations/003_employee_admin_activity.sql` and the fresh-install schema.
- Activity is written in the same transaction as employee create/reactivate, deactivate, PIN set/change, and import operations; integration coverage forces an audit foreign-key failure and checks the employee write rolls back.
- Snapshots keep employee ID and booleans for active state, PIN configured, and email configured/changed. Import events include imported/skipped counts and before/after states for affected IDs. PIN values and hashes, names, email values, and raw import rows are excluded.
- Migration 003 is additive and starts empty; it does not infer prior activity. Fresh schema and legacy migration checks verify employee/attendance data is preserved.

### Performance and loading

- The audit found dashboard attendance polling every 10 seconds (six scheduled full queries per minute per open dashboard), plus debounced queries when filters change. Quick-filter changes previously caused an immediate request and a second debounced request; the duplicate immediate request is removed.
- Added an ephemeral MySQL measurement script for 20,000 attendance rows and 1,000 employees. It measures the full dashboard query and JSON/gzip size, a seven-day date query and its index plan, employee listing response/time, and CSV size/time. **Measured values and index plan are pending CI execution.**
- Before splitting, the production build emitted one 912 kB JavaScript chunk (about 278 kB gzip). The current production build emits a 295.24 kB shared entry chunk (97.05 kB gzip), with the dashboard in its own 403.84 kB route chunk (116.26 kB gzip); employee, login, and public home routes also have separate chunks. This reduces initial-route JavaScript by about 68% raw and 65% gzip, while the administrator route loads its additional code when visited.
- Pagination is not added pending synthetic timing/size evidence and consideration of dashboard totals/charts that currently operate on the complete filtered record set.

### Migration and backup safety

- Fresh installation remains `database.sql`; it includes both audit tables. Existing installations follow migrations 001, 002, then 003 once each.
- Migration checks preserve synthetic legacy attendance rows and verify new tables. Existing attendance audit entries are transactionally coupled to attendance mutations; employee activity entries now receive the same atomicity guarantee.
- The migration guide now explains verified backup checks, restore rehearsal, MySQL DDL partial-failure behavior, and why rollback must be rehearsed against a separate restored database. It does not recommend a blind reverse-DDL or overwrite restore.
- No migration was run against a real database.

## Retained findings and decisions

- Location is browser reported and can be spoofed; geofence checks are policy filters, not proof of physical presence.
- Application-level audit tables are not tamper-proof against direct database writes or administrators with database access.
- Existing attendance records retain their source attendance date; an overnight check-out remains on the following calendar date and is covered by a synthetic integration case.
- The repository is already public. Its historical reachable blobs were scanned in phase one: no private-key blocks, GitHub/AWS token patterns, committed non-example `.env` files, or SQL employee/attendance seed inserts were found. Historical documentation/configuration contains contact addresses on personal and Rouvoo-related domains; their values are omitted here. This pass did not rewrite history or change visibility.
- **Decision required:** Rouvoo must confirm permission to publish internship-developed source code. Review whether the historical contact addresses are appropriate for public exposure. No legal/ownership clearance is inferred from the repository being public.
- No production dataset or backup was accessed, no deployment occurred, and SMTP delivery was not tested.

## Phase-one findings retained

- Admin routes use common server-side session authorization; unsafe methods require the per-session CSRF token. PIN hashes, active-state checks, per-employee/IP throttling, employee-row locking, attendance uniqueness, location validation, optional geofencing, formula-safe CSV export, escaped mail output, and notification failure isolation remain in place.
- Migration 001 keeps matched and unmatched attendance records and runs data preflight before its schema DDL. It clears legacy admin bearer tokens and requires a new login after upgrade.
- Phase one corrected the frontend dependency lock, dashboard wiring, admin session gating, multi-year month labels, concurrent rate-limit behavior, and attendance audit transaction handling. Phase-one CI passed at its recorded run in the repository history.

## Phase-two verification status

| Check | Result |
| --- | --- |
| Frontend Vitest | 28 passed locally |
| Frontend production build | Passed locally; route bundle sizes recorded above |
| Frontend ESLint | Passed locally |
| Backend PHPUnit | 9 tests, 15 assertions passed locally |
| Backend PHP syntax | Source and integration scripts passed locally |
| Fresh/legacy migration integration | Pending phase-two GitHub Actions |
| MySQL attendance, employee audit, session/CSRF and concurrency integrations | Pending phase-two GitHub Actions |
| Synthetic dataset performance measurements | Pending phase-two GitHub Actions |
| Full frontend/backend CI | Pending phase-two GitHub Actions |
