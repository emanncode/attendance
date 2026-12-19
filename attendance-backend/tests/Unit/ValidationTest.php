<?php

declare(strict_types=1);

use App\Utils\ApiException;
use App\Utils\Validator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ValidationTest extends TestCase
{
    public function testAcceptsValidAttendanceIdentityFields(): void
    {
        self::assertSame(42, Validator::requiredInt(['employee_id' => 42], 'employee_id', 1));
        self::assertSame('001234', Validator::pin(['pin' => '001234']));
    }

    #[DataProvider('invalidPins')]
    public function testRejectsInvalidPins(mixed $pin): void
    {
        $this->expectException(ApiException::class);
        Validator::pin(['pin' => $pin]);
    }

    public static function invalidPins(): iterable
    {
        yield 'short' => ['12345'];
        yield 'non numeric' => ['12a456'];
        yield 'integer instead of string' => [123456];
    }

    public function testRejectsImpossibleDatesAndOutOfRangeCoordinates(): void
    {
        try {
            Validator::date('2026-02-30', 'date');
            self::fail('Expected invalid calendar date to be rejected.');
        } catch (ApiException) {
            self::assertTrue(true);
        }

        try {
            Validator::number(['latitude' => 91.0], 'latitude', -90, 90);
            self::fail('Expected out-of-range latitude to be rejected.');
        } catch (ApiException) {
            self::assertTrue(true);
        }
    }
}
