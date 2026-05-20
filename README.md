# Attendance System - Backend API

PHP backend for employee attendance tracking system with geolocation support.

## Features

- ✅ Employee check-in/check-out with timestamp
- 📍 Location tracking (latitude & longitude)
- 👤 Employee name and designation capture
- 🔐 Admin authentication
- 📊 Attendance records management
- 📥 CSV export functionality

## Requirements

- PHP 7.4 or higher
- MySQL 5.7 or higher / MariaDB 10.4 or higher
- Apache/Nginx web server
- PDO PHP Extension
- JSON PHP Extension

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/attendance-backend.git
cd attendance-backend
```

### 2. Configure Database

Copy the example database configuration:

```bash
cp config/database.example.php config/database.php
```

Edit `config/database.php` with your database credentials:

```php
private $host = "localhost";
private $db_name = "attendance_db";
private $username = "root";
private $password = "your_password_here";
```

### 3. Create Database

Import the SQL schema:

```bash
mysql -u root -p < database.sql
```

Or use phpMyAdmin:
1. Go to http://localhost/phpmyadmin
2. Create database named `attendance_db`
3. Import `database.sql`

### 4. Configure CORS (Optional)

If your frontend runs on a different port, update `config/cors.php`:

```php
header("Access-Control-Allow-Origin: http://localhost:5173");
```

## API Endpoints

### Public Endpoints

#### Check In