<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\ApiException;
use RuntimeException;

/**
 * Optional, environment-driven attendance geofence.
 *
 * The distance is calculated from coordinates reported by the browser. It is
 * a policy check, not proof that the device is physically at the location.
 */
final class GeofencePolicy
{
    private const EARTH_RADIUS_METERS = 6371000.0;

    private function __construct(
        private readonly bool $enabled,
        private readonly float $latitude,
        private readonly float $longitude,
        private readonly float $radiusMeters,
        private readonly float $maxAccuracyMeters
    ) {
    }

    public static function fromEnvironment(): self
    {
        $rawEnabled = env_value('GEOFENCE_ENABLED', 'false') ?? 'false';
        $enabled = filter_var($rawEnabled, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);
        if ($enabled === null) {
            throw new RuntimeException('Invalid geofence configuration: GEOFENCE_ENABLED must be true or false');
        }

        if (!$enabled) {
            return new self(false, 0.0, 0.0, 0.0, 0.0);
        }

        $latitude = self::parseNumber('GEOFENCE_LATITUDE', -90.0, 90.0);
        $longitude = self::parseNumber('GEOFENCE_LONGITUDE', -180.0, 180.0);
        $radius = self::parseNumber('GEOFENCE_RADIUS_M', 1.0, 100000.0);
        $maxAccuracyRaw = env_value('GEOFENCE_MAX_ACCURACY_M', '0') ?? '0';
        if (!preg_match('/^\d+(?:\.\d+)?$/', $maxAccuracyRaw)) {
            throw new RuntimeException('Invalid geofence configuration: GEOFENCE_MAX_ACCURACY_M must be a number');
        }
        $maxAccuracy = (float) $maxAccuracyRaw;
        if ($maxAccuracy < 0 || $maxAccuracy > 100000) {
            throw new RuntimeException('Invalid geofence configuration: GEOFENCE_MAX_ACCURACY_M is out of range');
        }

        return new self(true, $latitude, $longitude, $radius, $maxAccuracy);
    }

    public function isEnabled(): bool
    {
        return $this->enabled;
    }

    public function assertWithin(float $latitude, float $longitude, float $accuracyMeters): void
    {
        if (!$this->enabled) {
            return;
        }

        if ($this->maxAccuracyMeters > 0 && $accuracyMeters > $this->maxAccuracyMeters) {
            throw new ApiException(422, 'Location accuracy is too low for attendance. Move to an open area and try again.', [
                'errors' => ['accuracy_m' => 'Location accuracy is too low for attendance.'],
            ]);
        }

        if (self::distanceMeters($latitude, $longitude, $this->latitude, $this->longitude) > $this->radiusMeters) {
            throw new ApiException(422, 'Your location is outside the allowed attendance area.', [
                'errors' => ['location' => 'Your location is outside the allowed attendance area.'],
            ]);
        }
    }

    public static function distanceMeters(
        float $fromLatitude,
        float $fromLongitude,
        float $toLatitude,
        float $toLongitude
    ): float {
        $lat1 = deg2rad($fromLatitude);
        $lat2 = deg2rad($toLatitude);
        $deltaLat = deg2rad($toLatitude - $fromLatitude);
        $deltaLng = deg2rad($toLongitude - $fromLongitude);

        $a = sin($deltaLat / 2) ** 2
            + cos($lat1) * cos($lat2) * sin($deltaLng / 2) ** 2;
        $a = min(1.0, max(0.0, $a));

        return 2 * self::EARTH_RADIUS_METERS * asin(sqrt($a));
    }

    private static function parseNumber(string $name, float $min, float $max): float
    {
        $raw = env_value($name);
        if ($raw === null || !preg_match('/^-?\d+(?:\.\d+)?$/', $raw)) {
            throw new RuntimeException("Invalid geofence configuration: {$name} is required and must be a number");
        }

        $value = (float) $raw;
        if (!is_finite($value) || $value < $min || $value > $max) {
            throw new RuntimeException("Invalid geofence configuration: {$name} is out of range");
        }

        return $value;
    }
}
