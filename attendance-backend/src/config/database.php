<?php

declare(strict_types=1);

require_once __DIR__ . '/../Utils/helpers.php';

loadEnv(__DIR__ . '/../../.env');

date_default_timezone_set(env_value('APP_TIMEZONE', 'Africa/Lagos') ?? 'Africa/Lagos');

final class Database
{
    private string $host;
    private string $port;
    private string $db_name;
    private string $username;
    private string $password;
    private string $timezone;
    private ?string $socket;

    public ?PDO $conn = null;

    public function __construct()
    {
        $this->host = env_value('DB_HOST', '127.0.0.1') ?? '127.0.0.1';
        $this->port = env_value('DB_PORT', '3306') ?? '3306';
        $this->db_name = env_value('DB_NAME', 'attendance_db') ?? 'attendance_db';
        $this->username = env_value('DB_USER', 'root') ?? 'root';
        $this->password = env_value('DB_PASS', '') ?? '';
        $this->socket = env_value('DB_SOCKET');

        $timezone = env_value('DB_TIMEZONE', '+01:00') ?? '+01:00';
        $this->timezone = preg_match('/^(?:[+-](?:0\d|1[0-3]):[0-5]\d|\+14:00)$/', $timezone)
            ? $timezone
            : '+01:00';

        if (!preg_match('/^\d{1,5}$/', $this->port)) {
            $this->port = '3306';
        }
    }

    public function getConnection(): PDO
    {
        if ($this->conn instanceof PDO) {
            return $this->conn;
        }

        $dsn = $this->socket !== null
            ? sprintf('mysql:unix_socket=%s;dbname=%s;charset=utf8mb4', $this->socket, $this->db_name)
            : sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                $this->host,
                $this->port,
                $this->db_name
            );

        try {
            $this->conn = new PDO($dsn, $this->username, $this->password, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_STRINGIFY_FETCHES => false,
                PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '{$this->timezone}'",
            ]);
        } catch (PDOException $e) {
            error_log('Database connection failed: ' . $e->getMessage());
            throw new RuntimeException('Database connection failed.', 0, $e);
        }

        return $this->conn;
    }
}
