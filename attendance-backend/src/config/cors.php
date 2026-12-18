<?php

declare(strict_types=1);

use App\Utils\Response;

/**
 * Apply a strict origin allow-list and common API security headers.
 * Requests with no Origin header (same-origin navigation, CLI tooling) are
 * allowed; browser requests from unlisted origins are rejected outright.
 */
function applyCorsPolicy(): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    header('Cache-Control: no-store');
    header('Vary: Origin');

    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    $allowedOrigins = allowedCorsOrigins();

    if (is_string($origin) && $origin !== '') {
        if (!in_array($origin, $allowedOrigins, true)) {
            Response::error(403, 'Origin not allowed');
        }

        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, X-Requested-With');
        header('Access-Control-Max-Age: 600');
    }

    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

/** @return list<string> */
function allowedCorsOrigins(): array
{
    $raw = env_value('ALLOWED_ORIGINS') ?? env_value('ALLOWED_ORIGIN');

    if ($raw === null) {
        // Local development keeps a sensible default. Production must set
        // ALLOWED_ORIGINS explicitly; an unset allow-list rejects every
        // browser cross-origin request (fail closed).
        return app_env() === 'production' ? [] : ['http://localhost:5173'];
    }

    $origins = [];
    foreach (explode(',', $raw) as $candidate) {
        $candidate = rtrim(trim($candidate), '/');
        if ($candidate !== '' && preg_match('#^https?://[^/\s]+$#i', $candidate)) {
            $origins[] = $candidate;
        }
    }

    return array_values(array_unique($origins));
}
