<?php

declare(strict_types=1);

namespace App\Utils;

final class Response
{
    /** @param array<string, mixed> $payload */
    public static function json(array $payload, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=UTF-8');
        echo json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        );
        exit;
    }

    /** @param array<string, mixed> $extra */
    public static function success(mixed $data = null, string $message = '', int $status = 200, array $extra = []): never
    {
        $payload = ['success' => true];
        if ($message !== '') {
            $payload['message'] = $message;
        }
        if ($data !== null || array_key_exists('data', $extra)) {
            $payload['data'] = $data;
        }

        self::json(array_merge($payload, $extra), $status);
    }

    /** @param array<string, mixed> $details */
    public static function error(int $status, string $message, array $details = []): never
    {
        self::json(array_merge([
            'success' => false,
            'message' => $message,
        ], $details), $status);
    }
}
