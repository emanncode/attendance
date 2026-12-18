<?php

declare(strict_types=1);

namespace App\Services;

use RuntimeException;
use Throwable;

/**
 * Lazily constructs the SMTP service so missing or broken mail configuration
 * never blocks attendance writes or administrator requests.
 */
final class EmailNotificationGateway implements NotificationGateway
{
    public function __construct(private ?EmailService $emailService = null)
    {
    }

    public function sendCheckIn(string $employeeName, string $designation, string $checkInTime, ?string $employeeEmail): bool
    {
        if ($employeeEmail === null || $employeeEmail === '') {
            return false;
        }

        try {
            return $this->service()->sendCheckInNotification($employeeName, $designation, $checkInTime, $employeeEmail);
        } catch (Throwable $e) {
            error_log('Email configuration error: ' . $e->getMessage());
            return false;
        }
    }

    public function sendCheckOut(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail
    ): bool {
        if ($employeeEmail === null || $employeeEmail === '') {
            return false;
        }

        try {
            return $this->service()->sendCheckOutNotification(
                $employeeName,
                $checkInTime,
                $checkOutTime,
                $duration,
                $employeeEmail
            );
        } catch (Throwable $e) {
            error_log('Email configuration error: ' . $e->getMessage());
            return false;
        }
    }

    public function sendDailySummary(string $date, int $total, int $onTime, int $late): bool
    {
        try {
            $service = $this->service();

            return $service->sendDailySummaryToAdmin($service->getAdminEmail(), $date, $total, $onTime, $late);
        } catch (Throwable $e) {
            error_log('Email configuration error: ' . $e->getMessage());
            return false;
        }
    }

    private function service(): EmailService
    {
        if (!$this->emailService instanceof EmailService) {
            try {
                $this->emailService = new EmailService();
            } catch (Throwable $e) {
                throw new RuntimeException('Email service is not configured correctly.', 0, $e);
            }
        }

        return $this->emailService;
    }
}
