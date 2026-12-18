<?php

declare(strict_types=1);

/**
 * Application bootstrap shared by the router, endpoint files, CLI scripts and
 * tests. It configures error handling so internal details never reach clients.
 */

if (is_file(__DIR__ . '/../vendor/autoload.php')) {
    require_once __DIR__ . '/../vendor/autoload.php';
}

// Small PSR-4 autoloader for application classes so a deployment that only
// runs `composer install` for PHPMailer still resolves App\* consistently.
spl_autoload_register(static function (string $class): void {
    $prefix = 'App\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }

    $relative = str_replace('\\', '/', substr($class, strlen($prefix)));
    $file = __DIR__ . '/' . $relative . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

require_once __DIR__ . '/config/database.php';

use App\Utils\ApiException;

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }

    // Deprecations should be logged, not turned into failed API requests.
    if ($severity === E_DEPRECATED || $severity === E_USER_DEPRECATED) {
        error_log("Deprecated: $message in $file:$line");
        return true;
    }

    throw new ErrorException($message, 0, $severity, $file, $line);
});

set_exception_handler(static function (Throwable $exception): void {
    if ($exception instanceof ApiException) {
        $status = $exception->getStatus();
        if ($status >= 500) {
            error_log(sprintf('API error %d: %s in %s:%d', $status, $exception->getMessage(), $exception->getFile(), $exception->getLine()));
        }

        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: application/json; charset=UTF-8');
            foreach ($exception->getHeaders() as $name => $value) {
                header("$name: $value");
            }
        }

        echo json_encode(array_merge([
            'success' => false,
            'message' => $exception->getMessage(),
        ], $exception->getDetails()), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        return;
    }

    error_log(sprintf(
        'Unhandled %s: %s in %s:%d',
        $exception::class,
        $exception->getMessage(),
        $exception->getFile(),
        $exception->getLine()
    ));

    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=UTF-8');
    }

    echo json_encode([
        'success' => false,
        'message' => 'Internal server error occurred.',
    ]);
});

/**
 * Apply the API security/CORS headers at the beginning of every HTTP entry
 * point. Kept behind a function so CLI test scripts can load bootstrap.php
 * without producing HTTP headers before their output.
 */
function start_api_request(): void
{
    require_once __DIR__ . '/config/cors.php';
    applyCorsPolicy();
}
