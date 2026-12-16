# Rouvoo Attendance System - Backend

A PHP-based REST API for managing employee attendance, featuring geolocation tracking, email notifications, and an admin dashboard.

---

## 🛠 Prerequisites & Installation

### 🐧 Linux (Ubuntu/Pop!_OS)
1. **Install PHP & Extensions**:
   ```bash
   sudo apt update
   sudo apt install php-cli php-mysql php-curl php-mbstring php-xml php-zip composer
   ```
2. **Install MySQL**:
   ```bash
   sudo apt install mysql-server
   sudo systemctl start mysql
   sudo systemctl enable mysql
   ```

### 🍎 macOS
1. **Install Homebrew**: (If not installed) `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"`
2. **Install PHP, MySQL & Composer**:
   ```bash
   brew install php mysql composer
   ```
3. **Start MySQL**:
   ```bash
   brew services start mysql
   ```

### 🪟 Windows
1. **Option A: XAMPP (Recommended)**:
   - Download and install [XAMPP](https://www.apachefriends.org/index.html).
   - Open XAMPP Control Panel and start **Apache** and **MySQL**.
2. **Option B: Manual Install**:
   - Download PHP from [windows.php.net](https://windows.php.net/download/).
   - Download MySQL Installer from [dev.mysql.com](https://dev.mysql.com/downloads/installer/).
   - Download Composer from [getcomposer.org](https://getcomposer.org/download/).
   - Ensure `php` and `mysql` are added to your System Environment Variables (PATH).

---

## 🚀 First-Time Setup

### 1. Database Configuration
Log into your MySQL account:
- **Linux/Mac**: `sudo mysql` (or `mysql -u root -p`)
- **Windows**: Open the "Shell" in XAMPP or run `mysql -u root -p` in CMD.

Run these commands inside the MySQL prompt:
```sql
CREATE DATABASE IF NOT EXISTS attendance_db;
CREATE USER IF NOT EXISTS 'attendance_user'@'localhost' IDENTIFIED BY 'your_db_password';
GRANT ALL PRIVILEGES ON attendance_db.* TO 'attendance_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

### 2. Import Database Schema
From the `attendance-backend/` folder:
```bash
mysql -u attendance_user -p attendance_db < database.sql
```
*(Use the strong database password you configured above.)*

### 3. Create Admin User
Create an admin account with your own strong password. Generate a bcrypt hash with PHP and insert it into the `admin_users` table:
```bash
php -r "echo password_hash('your_strong_password', PASSWORD_DEFAULT), PHP_EOL;"
```
```sql
INSERT INTO admin_users (username, password) VALUES ('admin', '<paste_generated_hash>');
```

### 4. Environment Variables
Create a `.env` file in the `attendance-backend/` folder:
```env
DB_HOST=127.0.0.1
DB_NAME=attendance_db
DB_USER=attendance_user
DB_PASS=your_db_password
ALLOWED_ORIGIN=http://localhost:5173

# SMTP / Email configuration (Gmail example)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your_email@gmail.com
MAIL_PASSWORD=your_app_password
MAIL_FROM_ADDRESS=noreply@example.com
MAIL_FROM_NAME=ROUVOO Attendance
# Optional: defaults to MAIL_USERNAME
MAIL_ADMIN_ADDRESS=admin@example.com
```

### 5. Install Dependencies
```bash
composer install
```

---

## 📅 Daily Starting Procedure

Follow these steps whenever you start a new coding session:

### 1. Start the Database
- **Linux**: `sudo systemctl start mysql`
- **Mac**: `brew services start mysql`
- **Windows**: Start MySQL in the XAMPP Control Panel.

### 2. Start the Backend API
Navigate to the `attendance-backend` folder and run:
- **Linux/Mac**: `./serve.sh`
- **Windows (Git Bash)**: `./serve.sh`
- **Windows (CMD/PowerShell)**: `php -S localhost:8000 -t public public/index.php`

### 3. Start the Frontend
In a **new** terminal window, navigate to `attendance-system` and run:
```bash
npm run dev
```

---

## 📝 API Endpoints

- **GET `/get-employees.php`**: Fetch list of employees for autocomplete.
- **POST `/check-in.php`**: Record employee arrival.
- **POST `/check-out.php`**: Record employee departure.
- **GET `/admin/get-all-records.php`**: Admin dashboard records view.

## 🛡️ License
MIT
