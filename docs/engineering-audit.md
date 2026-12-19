# Engineering audit and hardening record

**Reviewed:** 2026-12-19
**Repository:** combined `attendance` monorepo, branch `codex/ec-124-hardening`
**Baseline:** `58accc3` (`origin/main` at audit start)

This review distinguishes checked behavior from risks that need production-scale or deployment evidence. It does not treat source inspection as proof of deployed runtime behavior.

## Verified existing behavior

- The repository contains the React/TypeScript frontend and native PHP/MySQL API. The imported frontend and backend histories remain reachable in the commit graph; the repository had 48 reachable commits at review start.
- Backend dispatch uses an explicit route map. Admin routes other than login pass through the common server-session check; unsafe requests also require the session CSRF token.
- Admin credentials use server-side sessions with hashed bearer-token storage, expiry and revocation. The frontend restores session state through `AuthProvider`, keeps CSRF state in memory, and uses `ProtectedRoute`.
- Employee PIN hashes, active-state checks, per-employee/IP throttling, employee-row locking, attendance uniqueness, location validation and optional geofencing are present. Location is browser reported and cannot prove physical presence.
- Public employee search returns only the fields needed to select an employee. Admin record queries and exports require an admin session; export location columns are opt-in.
- Existing CSV formula escaping, escaped HTML mail output and notification failure isolation are present. Tests do not send email.
- Existing migration 001 preserves matched and unmatched attendance rows and aborts its preflight failure before schema DDL.

## Confirmed defects fixed in this branch

| Priority | Finding | Change and evidence |
| --- | --- | --- |
| P0 | `Admin.tsx` imported a missing employee-list export and omitted the required employee data for manual record creation. | Dashboard uses the existing admin API, passes its typed employee list to the dialog; TypeScript production build passes. |
| P0 | Dashboard access also depended on obsolete `localStorage.admin_username`, separate from the server-session provider. | Removed the second gate; AuthProvider/ProtectedRoute own the flow. Added session restoration, expiration, and logout tests. |
| P1 | Dashboard month labels omitted the year, so multi-year charts could show duplicate labels. | Labels include year; date helper tests pass. |
| P1 | Rate-limit check and failure recording were separate operations, allowing concurrent requests to pass the limit. | Attempts are consumed atomically before credential verification and cleared after success. Parallel MySQL integration test verifies exactly 5 accepted and 7 limited requests. A first-use deadlock observed by that test was fixed by committing bucket creation separately and retrying transient lock errors. |
| P1 | Admin attendance create/edit/delete had no accountability record. | Added `attendance_audit_log`, atomic create/update/delete entries with admin ID, timestamp, limited before/after data and optional reason, an admin-only read route, fresh-schema support and migration 002. Isolated MySQL integration verifies snapshots, actors and rollback when audit insertion fails. |

## Risks and architectural weaknesses

- Dashboard record queries currently have no pagination/limit, while the dashboard refreshes periodically. This is a scaling risk; no representative data volume was available to establish user impact. Measure query time and response size before choosing pagination.
- The production frontend build reports a 912 kB JavaScript chunk (about 278 kB gzip), above Vite's 500 kB advisory threshold. The build succeeds; investigate code splitting against actual routes and performance needs.
- The audit log begins when migration 002 is installed; earlier attendance changes cannot be reconstructed. Application-level append-only behavior does not prevent a database administrator or direct SQL writer from changing entries.
- The audit read endpoint is admin protected, but no dashboard history view is included in this change. It currently serves the audit data through the API.
- Employee imports and PIN/deactivation changes are not included in this attendance-specific audit log. Decide whether those operations need the same accountability before extending the schema.
- Browser geolocation can be spoofed; geofence checks are a policy filter rather than location attestation.
- The first GitHub Actions run passed the backend job but stopped the frontend job at `npm ci`: one `string-width` lock entry declared version 7.2.0 but pointed at a 10.2.0 tarball. The lock URL was corrected, compatible dependency patches were applied, and `npm audit` is now clean. GitHub Actions run `50417417258` passed both frontend and backend jobs, including clean install, audit, tests, build, lint, fresh/legacy migrations, rate-limit concurrency, and audit transactions. There is no deployment/runtime verification in this work.

## Test coverage added and remaining

- Frontend: Vitest script and 10 tests for date formatting, CSV safety, AuthProvider restoration, logout and expired sessions; clean install, production build, lint and dependency audit pass with zero advisories. Broader form/location/route tests remain.
- Backend: PHPUnit 11 unit tests cover validation, date/time behavior, geofence distance, location policy and CSV safety. Database integration scripts exercise fresh schema, legacy migration, throttling, concurrency, audit consistency, full employee PIN/check-in/check-out flows (wrong PIN, duplicate and missing check-in, stale/future location, geofence, inactive employee, failed notification isolation, public search, employee import), and admin session lifecycle (hashed token storage, CSRF value, idle and absolute expiry, revocation, login throttling) on an ephemeral MySQL service.
- Missing: browser-driven tests of admin pages and forms, a UI for viewing audit history, real SMTP delivery (intentionally excluded), and HTTP-level tests that execute route dispatch and the CSRF middleware end to end.

## Historical publication scan

Scanned all reachable Git blob contents, including imported history. No private-key blocks, GitHub/AWS token patterns, committed non-example `.env` files, or SQL employee/attendance seed inserts were found. Password-like matches were placeholder/example settings. Historical documentation and email configuration do contain email addresses on Gmail and Rouvoo-related domains; values are intentionally omitted from this report. Treat those addresses as possible personal or organizational contact data and review before considering the public history cleared. History was not rewritten. No employee attendance dataset was found; the one image in history is a frontend asset and was not assessed with OCR.

## Recommended order

1. Review historic contact addresses and confirm Rouvoo's permission to publish internship-developed source. The repository is already public; this branch does not change visibility.
2. Install migration 002 only after a verified backup in any existing non-test database; no real database was touched during this work.
3. Measure attendance query volume and add pagination only when the observed workload warrants it.
4. Expand service and frontend integration coverage around the remaining cases above.
