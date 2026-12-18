<?php

declare(strict_types=1);

namespace App\Services;

use PHPMailer\PHPMailer\PHPMailer;
use RuntimeException;
use Throwable;

final class EmailService
{
    private PHPMailer $mailer;
    private string $adminEmail;

    public function __construct(?PHPMailer $mailer = null)
    {
        $host = self::required('MAIL_HOST');
        $port = self::required('MAIL_PORT');
        if (!ctype_digit($port) || (int) $port < 1 || (int) $port > 65535) {
            throw new RuntimeException('Invalid email configuration: MAIL_PORT must be a valid port number');
        }

        $username = self::required('MAIL_USERNAME');
        $password = self::required('MAIL_PASSWORD');
        $fromAddress = self::required('MAIL_FROM_ADDRESS');
        $fromName = self::required('MAIL_FROM_NAME');

        if (!filter_var($fromAddress, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('Invalid email configuration: MAIL_FROM_ADDRESS must be a valid email address');
        }

        $adminEmail = self::optional('MAIL_ADMIN_ADDRESS') ?? $username;
        if (!filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('Invalid email configuration: MAIL_ADMIN_ADDRESS must be a valid email address');
        }
        $this->adminEmail = $adminEmail;

        $encryption = strtolower(self::optional('MAIL_ENCRYPTION') ?? 'tls');
        if (!in_array($encryption, ['tls', 'ssl', 'none'], true)) {
            throw new RuntimeException('Invalid email configuration: MAIL_ENCRYPTION must be tls, ssl or none');
        }

        $timeout = env_int('MAIL_TIMEOUT', 10, 1, 60);
        $this->mailer = $mailer ?? new PHPMailer(true);
        $this->mailer->CharSet = 'UTF-8';
        $this->mailer->isSMTP();
        $this->mailer->Host = $host;
        $this->mailer->SMTPAuth = true;
        $this->mailer->Username = $username;
        $this->mailer->Password = $password;
        $this->mailer->Port = (int) $port;
        $this->mailer->Timeout = $timeout;

        if ($encryption === 'ssl') {
            $this->mailer->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
        } elseif ($encryption === 'tls') {
            $this->mailer->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        } else {
            $this->mailer->SMTPSecure = '';
            $this->mailer->SMTPAutoTLS = false;
        }

        $this->mailer->setFrom($fromAddress, self::headerValue($fromName));
    }

    public function getAdminEmail(): string
    {
        return $this->adminEmail;
    }

    public function sendCheckInNotification(
        string $employeeName,
        string $designation,
        string $checkInTime,
        ?string $employeeEmail = null
    ): bool {
        if (!$this->validRecipient($employeeEmail)) {
            return false;
        }

        try {
            $this->resetRecipients();
            $this->mailer->addAddress((string) $employeeEmail);
            $this->mailer->addCC($this->adminEmail);

            $name = self::e($employeeName);
            $role = self::e($designation);
            $time = self::e($checkInTime);

            $this->mailer->isHTML(true);
            $this->mailer->Subject = self::headerValue("Check-In: {$employeeName} ({$designation})");
            $this->mailer->Body = "
                <h2>Hello {$name},</h2>
                <p>Your check-in has been recorded successfully.</p>
                <p><strong>Time:</strong> {$time}</p>
                <p><strong>Position:</strong> {$role}</p>
                <br>
                <p>Have a productive day!</p>
                <p>- ROUVOO Team</p>
            ";
            $this->mailer->AltBody = "Hello {$employeeName},\r\n\r\n"
                . "Your check-in has been recorded successfully.\r\n"
                . "Time: {$checkInTime}\r\n"
                . "Position: {$designation}\r\n\r\n"
                . "Have a productive day!\r\n- ROUVOO Team";

            $this->mailer->send();

            return true;
        } catch (Throwable $e) {
            self::logFailure($e);
            return false;
        }
    }

    public function sendCheckOutNotification(
        string $employeeName,
        string $checkInTime,
        string $checkOutTime,
        string $duration,
        ?string $employeeEmail = null
    ): bool {
        if (!$this->validRecipient($employeeEmail)) {
            return false;
        }

        try {
            $this->resetRecipients();
            $this->mailer->addAddress((string) $employeeEmail);

            $name = self::e($employeeName);
            $checkIn = self::e($checkInTime);
            $checkOut = self::e($checkOutTime);
            $durationText = self::e($duration);

            $this->mailer->isHTML(true);
            $this->mailer->Subject = 'Check-Out Summary';
            $this->mailer->Body = "
                <h2>Hello {$name},</h2>
                <p>Your check-out has been recorded.</p>
                <p><strong>Check-In:</strong> {$checkIn}</p>
                <p><strong>Check-Out:</strong> {$checkOut}</p>
                <p><strong>Total Hours:</strong> {$durationText}</p>
                <br>
                <p>Great work today!</p>
                <p>- ROUVOO Team</p>
            ";
            $this->mailer->AltBody = "Hello {$employeeName},\r\n\r\n"
                . "Your check-out has been recorded.\r\n"
                . "Check-In: {$checkInTime}\r\n"
                . "Check-Out: {$checkOutTime}\r\n"
                . "Total Hours: {$duration}\r\n\r\n"
                . "Great work today!\r\n- ROUVOO Team";

            $this->mailer->send();

            return true;
        } catch (Throwable $e) {
            self::logFailure($e);
            return false;
        }
    }

    public function sendDailySummaryToAdmin(
        string $adminEmail,
        string $date,
        int $totalRecords,
        int $onTime,
        int $late
    ): bool {
        if (!filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
            return false;
        }

        try {
            $this->resetRecipients();
            $this->mailer->addAddress($adminEmail);

            $safeDate = self::e($date);

            $this->mailer->isHTML(true);
            $this->mailer->Subject = self::headerValue("Daily Attendance Summary - {$date}");
            $this->mailer->Body = "
                <h2>Daily Attendance Report</h2>
                <p><strong>Date:</strong> {$safeDate}</p>
                <p><strong>Total Records:</strong> {$totalRecords}</p>
                <p><strong>On Time:</strong> {$onTime}</p>
                <p><strong>Late Arrivals:</strong> {$late}</p>
                <br>
                <p>Login to the dashboard for full details.</p>
                <p>- ROUVOO Attendance System</p>
            ";
            $this->mailer->AltBody = "Daily Attendance Report\r\n\r\n"
                . "Date: {$date}\r\nTotal Records: {$totalRecords}\r\n"
                . "On Time: {$onTime}\r\nLate Arrivals: {$late}\r\n\r\n"
                . "Login to the dashboard for full details.\r\n- ROUVOO Attendance System";

            $this->mailer->send();

            return true;
        } catch (Throwable $e) {
            self::logFailure($e);
            return false;
        }
    }

    private function resetRecipients(): void
    {
        $this->mailer->clearAddresses();
        $this->mailer->clearCCs();
        $this->mailer->clearBCCs();
        $this->mailer->clearReplyTos();
        $this->mailer->clearAttachments();
        $this->mailer->clearCustomHeaders();
    }

    private function validRecipient(?string $email): bool
    {
        return is_string($email) && $email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
    }

    private static function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function headerValue(string $value): string
    {
        $clean = trim(preg_replace('/[\r\n]+/', ' ', $value) ?? '');

        return mb_substr($clean, 0, 200);
    }

    private static function logFailure(Throwable $e): void
    {
        $detail = $e->getMessage();
        // Never include SMTP credentials in logs; PHPMailer messages contain
        // server responses and error codes only.
        error_log('Email delivery failed: ' . mb_substr($detail, 0, 500));
    }

    private static function required(string $name): string
    {
        $value = self::optional($name);
        if ($value === null) {
            throw new RuntimeException("Missing required email configuration: {$name}");
        }

        return $value;
    }

    private static function optional(string $name): ?string
    {
        $value = env_value($name);

        return $value === null || $value === '' ? null : $value;
    }
}
