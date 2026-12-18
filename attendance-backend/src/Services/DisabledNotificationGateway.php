<?php

declare(strict_types=1);

namespace App\Services;

/**
 * Gateway used when outbound email is deliberately disabled, for example in
 * local tests. It never opens an SMTP connection and reports non-delivery.
 */
final class DisabledNotificationGateway implements NotificationGateway
{
    public function sendCheckIn(string $employeeName, string $designation, string $checkInTime, ?string $employeeEmail): bool
    {
        return false;
    }

    public function sendCheckOut(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail
    ): bool {
        return false;
    }

    public function sendDailySummary(string $date, int $total, int $onTime, int $late): bool
    {
        return false;
    }
}
