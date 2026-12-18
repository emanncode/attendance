<?php

declare(strict_types=1);

namespace App\Utils;

use DateTimeImmutable;
use Throwable;

/**
 * Strict input validation helpers. Values are stored as entered (trimmed),
 * not HTML-escaped; output contexts handle their own escaping.
 */
final class Validator
{
    /** @param array<string, mixed> $data */
    public static function requiredString(array $data, string $field, int $min = 1, int $max = 255): string
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            self::fail($field, "Missing required field: $field");
        }
        if (!is_string($data[$field])) {
            self::fail($field, "Field '$field' must be a string");
        }

        $value = trim($data[$field]);
        if ($value === '' && $min > 0) {
            self::fail($field, "Field '$field' is required");
        }
        if (preg_match('/[\x00-\x1F\x7F]/', $value)) {
            self::fail($field, "Field '$field' contains invalid control characters");
        }

        $length = mb_strlen($value, 'UTF-8');
        if ($length < $min || $length > $max) {
            self::fail($field, "Field '$field' must be between $min and $max characters");
        }

        return $value;
    }

    /** @param array<string, mixed> $data */
    public static function optionalString(array $data, string $field, int $min = 1, int $max = 255): ?string
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            return null;
        }
        if (!is_string($data[$field])) {
            self::fail($field, "Field '$field' must be a string");
        }

        $value = trim($data[$field]);
        if ($value === '') {
            return null;
        }

        return self::requiredString($data, $field, $min, $max);
    }

    /**
     * An optional JSON number. Missing, null or empty values become null,
     * while non-numeric strings and out-of-range values are rejected.
     *
     * @param array<string, mixed> $data
     */
    public static function optionalNumber(array $data, string $field, float $min, float $max): ?float
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            return null;
        }

        return self::number($data, $field, $min, $max);
    }

    /**
     * Return an optional datetime string after strict validation.
     *
     * @param array<string, mixed> $data
     */
    public static function optionalDateTime(array $data, string $field): ?string
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            return null;
        }
        if (!is_string($data[$field])) {
            self::fail($field, "Field '$field' must be a string");
        }

        return self::dateTime($data[$field], $field);
    }

    /** @param array<string, mixed> $data */
    public static function requiredInt(array $data, string $field, int $min = 1, int $max = PHP_INT_MAX): int
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            self::fail($field, "Missing required field: $field");
        }
        if (!is_int($data[$field])) {
            self::fail($field, "Field '$field' must be an integer");
        }

        $value = $data[$field];
        if ($value < $min || $value > $max) {
            self::fail($field, "Field '$field' is out of range");
        }

        return $value;
    }

    /** @param array<string, mixed> $data */
    public static function number(array $data, string $field, float $min, float $max): float
    {
        if (!array_key_exists($field, $data) || $data[$field] === null) {
            self::fail($field, "Missing required field: $field");
        }

        $value = $data[$field];
        if (is_int($value)) {
            $value = (float) $value;
        }
        if (!is_float($value) || !is_finite($value)) {
            self::fail($field, "Field '$field' must be a finite number");
        }
        if ($value < $min || $value > $max) {
            self::fail($field, "Field '$field' is out of range");
        }

        return $value;
    }

    /** @param array<string, mixed> $data */
    public static function pin(array $data, string $field = 'pin', bool $required = true): ?string
    {
        if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
            if ($required) {
                self::fail($field, 'Attendance PIN is required');
            }

            return null;
        }
        if (!is_string($data[$field]) || !preg_match('/^\d{6}$/', $data[$field])) {
            self::fail($field, 'Attendance PIN must be exactly 6 digits');
        }

        return $data[$field];
    }

    /** @param array<string, mixed> $data */
    public static function optionalEmail(array $data, string $field = 'email'): ?string
    {
        $value = self::optionalString($data, $field, 3, 254);
        if ($value === null) {
            return null;
        }
        if (!filter_var($value, FILTER_VALIDATE_EMAIL)) {
            self::fail($field, 'Invalid email format');
        }

        return $value;
    }

    public static function date(string $value, string $field): string
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            self::fail($field, "Field '$field' must be a valid date (YYYY-MM-DD)");
        }

        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $value, app_timezone());
        if (!$parsed instanceof DateTimeImmutable || $parsed->format('Y-m-d') !== $value) {
            self::fail($field, "Field '$field' must be a valid date (YYYY-MM-DD)");
        }

        return $value;
    }

    public static function dateTime(string $value, string $field): string
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $value)) {
            self::fail($field, "Field '$field' must be a valid datetime (YYYY-MM-DD HH:MM:SS)");
        }

        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d H:i:s', $value, app_timezone());
        if (!$parsed instanceof DateTimeImmutable || $parsed->format('Y-m-d H:i:s') !== $value) {
            self::fail($field, "Field '$field' must be a valid datetime (YYYY-MM-DD HH:MM:SS)");
        }

        return $value;
    }

    /**
     * Validate an ISO-8601 timestamp from the browser and convert it to the
     * application's local datetime format.
     */
    public static function isoTimestamp(string $value, string $field): string
    {
        $pattern = '/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/';
        if (!preg_match($pattern, $value, $matches)) {
            self::fail($field, "Field '$field' must be an ISO-8601 timestamp with timezone");
        }

        // DateTimeImmutable silently normalises impossible dates such as
        // 2026-02-30, so check the calendar fields explicitly first.
        if (
            !checkdate((int) $matches[2], (int) $matches[3], (int) $matches[1])
            || (int) $matches[4] > 23
            || (int) $matches[5] > 59
            || (int) $matches[6] > 59
        ) {
            self::fail($field, "Field '$field' must be a valid timestamp");
        }

        try {
            $parsed = new DateTimeImmutable($value);
        } catch (Throwable) {
            self::fail($field, "Field '$field' must be a valid timestamp");
        }

        if (!$parsed instanceof DateTimeImmutable) {
            self::fail($field, "Field '$field' must be a valid timestamp");
        }

        return $parsed->setTimezone(app_timezone())->format('Y-m-d H:i:s');
    }

    /**
     * Convert a validated ISO-8601 timestamp to a DateTimeImmutable without
     * relying on the process default timezone.
     */
    public static function isoDateTime(string $value, string $field): \DateTimeImmutable
    {
        self::isoTimestamp($value, $field);

        return new \DateTimeImmutable($value);
    }

    /**
     * Validate an optional date range where both bounds must be present.
     *
     * @return array{0: ?string, 1: ?string}
     */
    public static function dateRange(?string $startDate, ?string $endDate): array
    {
        if (($startDate === null) !== ($endDate === null)) {
            self::fail('start_date', 'Both start_date and end_date are required together');
        }
        if ($startDate === null || $endDate === null) {
            return [null, null];
        }

        $startDate = self::date($startDate, 'start_date');
        $endDate = self::date($endDate, 'end_date');
        if ($startDate > $endDate) {
            self::fail('start_date', 'start_date must not be after end_date');
        }

        return [$startDate, $endDate];
    }

    /**
     * Escape LIKE wildcards using a "!" escape character. Queries that use
     * the result must add ESCAPE '!'.
     */
    public static function likeTerm(string $value): string
    {
        return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
    }

    public static function fail(string $field, string $message, int $status = 400): never
    {
        throw new ApiException($status, $message, ['errors' => [$field => $message]]);
    }
}
