# Rouvoo Attendance System - Backend

A PHP-based REST API for managing employee attendance, featuring geolocation tracking, email notifications, and an admin dashboard.

## Prerequisites

- PHP 8.0+
- MySQL/MariaDB
- Composer (for PHPMailer)

## Setup

1.  **Clone the repository** (if not already done).
2.  **Database Configuration**:
    - Import the `database.sql` file into your MySQL server.
    - Create a user and grant privileges:
      ```sql
      CREATE USER 'attendance_user'@'localhost' IDENTIFIED BY 'your_db_password';
      GRANT ALL PRIVILEGES ON attendance_db.* TO 'attendance_user'@'localhost';
      FLUSH PRIVILEGES;
      ```
3.  **Environment Variables**:
    - Copy `.env.example` (if exists) or create a `.env` file in the root:
      ```env
      DB_HOST=localhost
      DB_NAME=attendance_db
      DB_USER=attendance_user
      DB_PASS=your_db_password
      ALLOWED_ORIGIN=http://localhost:5173
      GMAILER_HOST=smtp.gmail.com
      GMAILER_PORT=587
      GMAILER_PASS=your_app_password
      GMAILER_ACCT=your_email@gmail.com
      ```
4.  **Install Dependencies**:
    ```bash
    composer install
    ```

## Running the Server

For development, you can use the built-in PHP server. A script is provided for convenience:

```bash
chmod +x serve.sh
./serve.sh
```

This will start the server at `http://localhost:8000`. It uses `public/index.php` as a router to handle requests.

## API Structure

- **Public Endpoints**:
    - `POST /check-in.php`: Record employee arrival.
    - `POST /check-out.php`: Record employee departure.
    - `GET /get-employees.php`: Fetch list of employees for autocomplete.
    - `GET /get-records.php`: Fetch attendance records for today or a specific employee.
- **Admin Endpoints** (Requires Session/Token):
    - `POST /admin/login.php`: Admin authentication.
    - `GET /admin/get-all-records.php`: Comprehensive record list with filters.
    - `POST /admin/add-employee.php`: Add a new employee to the system.
    - `EXPORT /admin/export.php`: Export records to CSV.

## Key Features

- **Geolocation**: Stores latitude/longitude for every check-in/out.
- **Midnight Support**: Correctly handles shifts that cross the UTC midnight boundary.
- **Email Notifications**: Sends automated emails to employees upon successful check-in/out.

## License
MIT
