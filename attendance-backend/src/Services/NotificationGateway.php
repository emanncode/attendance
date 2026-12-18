<?php

declare(strict_types=1);

namespace App\Services;

interface NotificationGateway
{
    public function sendCheckIn(string $employeeName, string $designation, string $checkInTime, ?string $employeeEmail): bool;

    public function sendCheckOut(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail
    ): bool;

    public function sendDailySummary(string $date, int $total, int $onTime, int $late): bool;
}
