<?php

declare(strict_types=1);

/**
 * Read a configuration value from the real process environment first, then
 * from values loaded from the local .env file.
 */
function env_value(string $key, ?string $default = null): ?string
{
    $value = getenv($key);
    if ($value === false || $value === '') {
        $value = $_ENV[$key] ?? $_SERVER[$key] ?? null;
    }

    if (!is_string($value)) {
        return $default;
    }

    $value = trim($value);

    return $value === '' ? $default : $value;
}

function app_env(): string
{
    $environment = strtolower((string) env_value('APP_ENV', 'production'));

    return in_array($environment, ['production', 'development', 'testing'], true)
        ? $environment
        : 'production';
}

function env_bool(string $key, bool $default = false): bool
{
    $value = env_value($key);
    if ($value === null) {
        return $default;
    }

    $parsed = filter_var($value, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);

    return $parsed ?? $default;
}

function env_int(string $key, int $default, ?int $min = null, ?int $max = null): int
{
    $value = env_value($key);
    if ($value === null || !preg_match('/^-?\d+$/', $value)) {
        return $default;
    }

    $parsed = (int) $value;
    if ($min !== null && $parsed < $min) {
        return $default;
    }
    if ($max !== null && $parsed > $max) {
        return $default;
    }

    return $parsed;
}

/**
 * Load key=value pairs from a local .env file without overwriting real
 * environment variables. This keeps test and deployment overrides reliable.
 */
function loadEnv(string $path): void
{
    if (!is_file($path) || !is_readable($path)) {
        return;
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }

        $parts = explode('=', $line, 2);
        if (count($parts) !== 2) {
            continue;
        }

        $name = trim($parts[0]);
        if ($name === '' || !preg_match('/^[A-Z0-9_]+$/i', $name)) {
            continue;
        }

        // Real environment variables win over the local file.
        if (getenv($name) !== false) {
            continue;
        }

        $value = trim($parts[1]);
        if (strlen($value) >= 2) {
            $first = $value[0];
            $last = $value[strlen($value) - 1];
            if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                $value = substr($value, 1, -1);
            }
        }

        $_ENV[$name] = $value;
        $_SERVER[$name] = $value;
    }
}

function app_timezone(): DateTimeZone
{
    static $timezone = null;

    if (!$timezone instanceof DateTimeZone) {
        $timezone = new DateTimeZone(env_value('APP_TIMEZONE', 'Africa/Lagos') ?? 'Africa/Lagos');
    }

    return $timezone;
}

/**
 * Return the connecting client's IP address. Only REMOTE_ADDR is trusted;
 * forwarding headers are intentionally ignored because they are spoofable
 * unless a trusted reverse proxy is configured at the web-server layer.
 */
function client_ip(): string
{
    $address = $_SERVER['REMOTE_ADDR'] ?? 'unknown';

    return is_string($address) && filter_var($address, FILTER_VALIDATE_IP) ? $address : 'unknown';
}
