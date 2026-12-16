<?php
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/database.php';

class EmailService {
    private $mailer;
    private string $adminEmail;

    private static function getEnvValue(string $name): ?string {
        $value = getenv($name);
        if ($value === false || $value === '') {
            $value = $_ENV[$name] ?? $_SERVER[$name] ?? null;
        }

        if (!is_string($value)) {
            return null;
        }

        $value = trim($value);
        return $value === '' ? null : $value;
    }

    private static function requireEnvValue(string $name): string {
        $value = self::getEnvValue($name);
        if ($value === null) {
            throw new RuntimeException("Missing required email configuration: $name");
        }
        return $value;
    }

    public function __construct() {
        $host = self::requireEnvValue('MAIL_HOST');
        $portValue = self::requireEnvValue('MAIL_PORT');
        if (!ctype_digit($portValue) || (int)$portValue < 1 || (int)$portValue > 65535) {
            throw new RuntimeException('Invalid email configuration: MAIL_PORT must be a valid port number');
        }

        $username = self::requireEnvValue('MAIL_USERNAME');
        $password = self::requireEnvValue('MAIL_PASSWORD');
        $fromAddress = self::requireEnvValue('MAIL_FROM_ADDRESS');
        $fromName = self::requireEnvValue('MAIL_FROM_NAME');

        if (!filter_var($fromAddress, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('Invalid email configuration: MAIL_FROM_ADDRESS must be a valid email address');
        }

        $adminEmail = self::getEnvValue('MAIL_ADMIN_ADDRESS') ?? $username;
        if (!filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('Invalid email configuration: MAIL_ADMIN_ADDRESS must be a valid email address');
        }
        $this->adminEmail = $adminEmail;

        $this->mailer = new PHPMailer(true);

        // SMTP Configuration
        $this->mailer->isSMTP();
        $this->mailer->Host = $host;
        $this->mailer->SMTPAuth = true;
        $this->mailer->Username = $username;
        $this->mailer->Password = $password;
        $this->mailer->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        $this->mailer->Port = (int)$portValue;

        // Default sender
        $this->mailer->setFrom($fromAddress, $fromName);
    }

    public function getAdminEmail(): string {
        return $this->adminEmail;
    }

    public function sendCheckInNotification($employeeName, $designation, $checkInTime, $employeeEmail = null) {
        if (!$employeeEmail) return false;

        try {
            $this->mailer->clearAddresses();
            $this->mailer->clearCCs();
            $this->mailer->addAddress($employeeEmail);
            // Also CC the admin so you get a copy
            $this->mailer->addCC($this->adminEmail);

            $this->mailer->isHTML(true);
            $this->mailer->Subject = "Check-In: $employeeName ($designation)";
            $this->mailer->Body = "
                <h2>Hello $employeeName,</h2>
                <p>Your check-in has been recorded successfully.</p>
                <p><strong>Time:</strong> $checkInTime</p>
                <p><strong>Position:</strong> $designation</p>
                <br>
                <p>Have a productive day!</p>
                <p>- ROUVOO Team</p>
            ";

            $this->mailer->send();
            return true;
        } catch (Exception $e) {
            error_log("Email error: " . $this->mailer->ErrorInfo);
            return false;
        }
    }
    
    public function sendCheckOutNotification($employeeName, $checkInTime, $checkOutTime, $duration, $employeeEmail = null) {
        if (!$employeeEmail) return false;
        
        try {
            $this->mailer->clearAddresses();
            $this->mailer->clearCCs();
            $this->mailer->addAddress($employeeEmail);
            
            $this->mailer->isHTML(true);
            $this->mailer->Subject = 'Check-Out Summary';
            $this->mailer->Body = "
                <h2>Hello $employeeName,</h2>
                <p>Your check-out has been recorded.</p>
                <p><strong>Check-In:</strong> $checkInTime</p>
                <p><strong>Check-Out:</strong> $checkOutTime</p>
                <p><strong>Total Hours:</strong> $duration</p>
                <br>
                <p>Great work today!</p>
                <p>- ROUVOO Team</p>
            ";
            
            $this->mailer->send();
            return true;
        } catch (Exception $e) {
            error_log("Email error: " . $this->mailer->ErrorInfo);
            return false;
        }
    }
    
    public function sendDailySummaryToAdmin($adminEmail, $date, $totalRecords, $onTime, $late) {
        try {
            $this->mailer->clearAddresses();
            $this->mailer->clearCCs();
            $this->mailer->addAddress($adminEmail);
            
            $this->mailer->isHTML(true);
            $this->mailer->Subject = "Daily Attendance Summary - $date";
            $this->mailer->Body = "
                <h2>Daily Attendance Report</h2>
                <p><strong>Date:</strong> $date</p>
                <p><strong>Total Records:</strong> $totalRecords</p>
                <p><strong>On Time:</strong> $onTime</p>
                <p><strong>Late Arrivals:</strong> $late</p>
                <br>
                <p>Login to the dashboard for full details.</p>
                <p>- ROUVOO Attendance System</p>
            ";
            
            $this->mailer->send();
            return true;
        } catch (Exception $e) {
            error_log("Email error: " . $this->mailer->ErrorInfo);
            return false;
        }
    }
}
?>
