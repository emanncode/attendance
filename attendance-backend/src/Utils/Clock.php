<?php

declare(strict_types=1);

namespace App\Utils;

use DateTimeImmutable;

/**
 * Single source of application time. Tests may set TEST_NOW only when
 * APP_ENV=testing, which makes overnight and expiry tests deterministic.
 */
final class Clock
{
    public static function now(): DateTimeImmutable
    {
        if (app_env() === 'testing') {
            $override = env_value('TEST_NOW');
            if ($override !== null) {
                $parsed = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $override, app_timezone());
                if ($parsed instanceof DateTimeImmutable && $parsed->format('Y-m-d H:i:s') === $override) {
                    return $parsed;
                }
            }
        }

        return new DateTimeImmutable('now', app_timezone());
    }

    public static function nowString(): string
    {
        return self::now()->format('Y-m-d H:i:s');
    }

    public static function today(): string
    {
        return self::now()->format('Y-m-d');
    }
}
