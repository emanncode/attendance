<?php

declare(strict_types=1);

namespace App\Utils;

use JsonException;

final class Request
{
    public const DEFAULT_MAX_BODY_BYTES = 1_048_576;

    public static function method(): string
    {
        return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    }

    public static function requireMethod(string ...$allowed): string
    {
        $method = self::method();
        if (!in_array($method, array_map('strtoupper', $allowed), true)) {
            throw new ApiException(405, 'Method not allowed', [], ['Allow' => implode(', ', $allowed)]);
        }

        return $method;
    }

    /**
     * Decode a JSON object request body. Arrays, scalar bodies, invalid JSON
     * and oversized bodies are rejected with a 4xx response.
     *
     * @return array<string, mixed>
     */
    public static function json(int $maxBytes = self::DEFAULT_MAX_BODY_BYTES): array
    {
        $declaredLength = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : 0;
        if ($declaredLength > $maxBytes) {
            throw new ApiException(413, 'Request body is too large');
        }

        // Requiring application/json prevents HTML form/text-plain CSRF
        // requests from reaching JSON state-changing handlers.
        $contentType = strtolower(trim(explode(';', (string) ($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        if ($contentType !== 'application/json') {
            throw new ApiException(415, 'Content-Type must be application/json');
        }

        $raw = file_get_contents('php://input');
        if ($raw === false || strlen($raw) > $maxBytes) {
            throw new ApiException(413, 'Request body is too large');
        }

        $raw = trim($raw);
        if ($raw === '') {
            throw new ApiException(400, 'Request body must be a JSON object');
        }

        // A JSON list (including []) is not a valid request object. An empty
        // object decodes to [] in PHP, so check the first non-whitespace byte.
        if ($raw[0] !== '{') {
            throw new ApiException(400, 'Request body must be a JSON object');
        }

        try {
            $decoded = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ApiException(400, 'Malformed JSON body');
        }

        if (!is_array($decoded)) {
            throw new ApiException(400, 'Request body must be a JSON object');
        }

        return $decoded;
    }

    public static function queryString(string $key, ?int $maxLength = null): ?string
    {
        if (!array_key_exists($key, $_GET)) {
            return null;
        }

        $value = $_GET[$key];
        if (!is_string($value)) {
            throw new ApiException(400, "Query parameter '$key' must be a single value");
        }

        $value = trim($value);
        if ($value === '') {
            return null;
        }
        if (!mb_check_encoding($value, 'UTF-8') || preg_match('/[\x00-\x1F\x7F]/', $value)) {
            throw new ApiException(400, "Query parameter '$key' contains invalid characters");
        }
        if ($maxLength !== null && mb_strlen($value, 'UTF-8') > $maxLength) {
            throw new ApiException(400, "Query parameter '$key' is too long");
        }

        return $value;
    }

    public static function queryInt(string $key, int $min = 1, int $max = PHP_INT_MAX): ?int
    {
        $raw = self::queryString($key, 20);
        if ($raw === null) {
            return null;
        }
        if (!preg_match('/^\d+$/', $raw)) {
            throw new ApiException(400, "Query parameter '$key' must be a positive integer");
        }

        $value = (int) $raw;
        if ($value < $min || $value > $max) {
            throw new ApiException(400, "Query parameter '$key' is out of range");
        }

        return $value;
    }

    public static function queryFlag(string $key): bool
    {
        $raw = self::queryString($key, 5);
        if ($raw === null) {
            return false;
        }
        if (!in_array($raw, ['1', '0', 'true', 'false'], true)) {
            throw new ApiException(400, "Query parameter '$key' must be 1 or 0");
        }

        return $raw === '1' || $raw === 'true';
    }
}
