<?php

declare(strict_types=1);

require_once __DIR__ . '/../bootstrap.php';

use App\Services\AdminAuthService;
use App\Services\RateLimiter;
use App\Utils\Request;
use App\Utils\Response;

/** @return array<string, mixed> */
function admin_cookie_options(int $expiresAt): array
{
    $secureDefault = app_env() === 'production';
    $secure = env_bool('SESSION_COOKIE_SECURE', $secureDefault);
    $sameSite = ucfirst(strtolower((string) env_value('SESSION_COOKIE_SAMESITE', 'Lax')));

    if (!in_array($sameSite, ['Lax', 'Strict', 'None'], true)) {
        $sameSite = 'Lax';
    }
    if ($sameSite === 'None') {
        $secure = true;
    }

    $options = [
        'expires' => $expiresAt,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => $sameSite,
    ];

    $domain = env_value('SESSION_COOKIE_DOMAIN');
    if ($domain !== null) {
        $options['domain'] = $domain;
    }

    return $options;
}

function set_admin_cookie(string $token, int $expiresAt): void
{
    setcookie(AdminAuthService::COOKIE_NAME, $token, admin_cookie_options($expiresAt));
}

function clear_admin_cookie(): void
{
    setcookie(AdminAuthService::COOKIE_NAME, '', admin_cookie_options(time() - 3600));
    unset($_COOKIE[AdminAuthService::COOKIE_NAME]);
}

function admin_auth_service(): AdminAuthService
{
    static $service = null;
    if (!$service instanceof AdminAuthService) {
        $database = new Database();
        $db = $database->getConnection();
        $service = new AdminAuthService($db, new RateLimiter($db));
    }

    return $service;
}

/**
 * Central authorization middleware for every administrator endpoint.
 * Unsafe methods additionally require the per-session CSRF token.
 *
 * @return array{session_id: int, admin_id: int, username: string, csrf_token: string, expires_at: string}
 */
function require_admin_session(): array
{
    $token = $_COOKIE[AdminAuthService::COOKIE_NAME] ?? null;
    if (!is_string($token) || $token === '') {
        Response::error(401, 'Unauthorized: no active session');
    }

    $session = admin_auth_service()->authenticate($token);
    if ($session === null) {
        clear_admin_cookie();
        Response::error(401, 'Unauthorized: session expired or invalid');
    }

    $method = Request::method();
    if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!is_string($provided) || $provided === '' || !hash_equals($session['csrf_token'], $provided)) {
            Response::error(403, 'Invalid or missing CSRF token');
        }
    }

    return $session;
}

/** @return array{session_id: int, admin_id: int, username: string, csrf_token: string, expires_at: string} */
function verifyAdminToken(): array
{
    return require_admin_session();
}
