<?php

declare(strict_types=1);

use App\Services\AttendanceService;
use App\Services\GeofencePolicy;
use App\Utils\CsvExporter;
use PHPUnit\Framework\TestCase;

final class AttendanceSafetyTest extends TestCase
{
    public function testCsvCellsNeutralizeFormulaPrefixesAndPreserveOrdinaryText(): void
    {
        self::assertSame("'=SUM(A1:A2)", CsvExporter::cell('=SUM(A1:A2)'));
        self::assertSame("'  @SUM(A1:A2)", CsvExporter::cell('  @SUM(A1:A2)'));
        self::assertSame('Ada Lovelace', CsvExporter::cell('Ada Lovelace'));
    }

    public function testCsvLocationColumnsAreOptIn(): void
    {
        $record = [
            'id' => 1,
            'employee_name' => 'Ada',
            'designation' => 'Engineer',
            'date' => '2026-06-15',
            'check_in_time' => '2026-06-15 09:00:00',
        ];

        $defaultCsv = CsvExporter::attendance([$record]);
        $locationCsv = CsvExporter::attendance([$record], true);
        self::assertStringNotContainsString('Latitude', $defaultCsv);
        self::assertStringContainsString('Check In Latitude', $locationCsv);
    }

    public function testGeofenceDistanceIsZeroForSamePointAndPositiveForDifferentPoints(): void
    {
        self::assertSame(0.0, GeofencePolicy::distanceMeters(0.0, 0.0, 0.0, 0.0));
        self::assertGreaterThan(1000, GeofencePolicy::distanceMeters(0.0, 0.0, 0.01, 0.0));
    }

    public function testAttendanceDurationSupportsOvernightShifts(): void
    {
        $checkIn = new DateTimeImmutable('2026-06-15 22:30:00');
        $checkOut = new DateTimeImmutable('2026-06-16 06:00:00');

        self::assertSame('7 hours 30 minutes', AttendanceService::formatDuration($checkIn, $checkOut));
    }
}
