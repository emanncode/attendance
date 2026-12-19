# API route map

The backend front controller explicitly maps routes in `attendance-backend/public/index.php`. Request and response details are implemented in the PHP endpoint handlers and frontend types in `attendance-system/src/services/api.ts`.

| Route | Method | Access | Purpose |
| --- | --- | --- | --- |
| `/get-employees.php` | GET | Public, query `q` | Search active employees; returns only selection fields. |
| `/check-in.php` | POST | Employee ID + PIN | Record attendance start with client location data. |
| `/check-out.php` | POST | Employee ID + PIN | Close the active attendance record with location data. |
| `/admin/login.php` | POST | Public credentials | Start an administrator session and return its CSRF token. |
| `/admin/session.php` | GET | Admin session cookie | Verify and restore the current session. |
| `/admin/logout.php` | POST + CSRF | Admin session cookie | Revoke the current server-side session. |
| `/admin/get-employees.php` | GET | Admin session cookie | List active employees for admin workflows. |
| `/admin/employees.php` | GET | Admin session cookie | List employees represented in attendance records. |
| `/admin/add-employee.php` | POST + CSRF | Admin session cookie | Add or reactivate an employee. |
| `/admin/delete-employee.php` | DELETE + CSRF | Admin session cookie | Deactivate an employee while retaining attendance history. |
| `/admin/set-employee-pin.php` | POST + CSRF | Admin session cookie | Set an employee attendance PIN. |
| `/admin/import-employees.php` | POST + CSRF | Admin session cookie | Import employee rows. |
| `/admin/get-all-records.php` | GET | Admin session cookie | Query attendance records. |
| `/admin/create-record.php` | POST + CSRF | Admin session cookie | Create a manual attendance record; optional `reason` is retained in the audit log. |
| `/admin/update-record.php` | PUT + CSRF | Admin session cookie | Correct attendance times; before/after values and optional `reason` are retained in the audit log. |
| `/admin/delete-record.php` | DELETE + CSRF | Admin session cookie | Delete an attendance record while retaining its limited audit snapshot and optional `reason`. |
| `/admin/attendance-audit.php?id={id}` | GET | Admin session cookie | Read up to the latest 100 audit entries for an attendance record. |
| `/admin/export.php` | GET | Admin session cookie | Export filtered attendance data; location columns are opt-in with `include_location`. |
| `/admin/send-daily-summary.php` | POST + CSRF | Admin session cookie | Send a daily summary email when enabled/configured. |
| `/get-records.php` | GET | Admin session cookie | Authenticated attendance history compatibility route. |

All administrator state-changing routes require the session CSRF token. The session cookie is HttpOnly; the frontend keeps the CSRF token in memory and restores it from the session endpoint after reload.

Location payloads are reported by the browser and validated for coordinates, accuracy, and capture time. They are not independent proof of the user's physical location.

Attendance audit records cover administrator create/update/delete actions after the audit migration is installed. They exclude names, email addresses, PINs, and location coordinates; they retain employee ID, attendance date/times, administrator ID, timestamp, and optional reason.
