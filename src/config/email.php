<?php
use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

require __DIR__ . '/../../vendor/autoload.php';

class EmailService {
    private $mailer;
    
    public function __construct() {
        $this->mailer = new PHPMailer(true);
        
        // SMTP Configuration
        $this->mailer->isSMTP();
        $this->mailer->Host = 'smtp.gmail.com';
        $this->mailer->SMTPAuth = true;
        $this->mailer->Username = 'your_email@gmail.com'; // Change to official email
        $this->mailer->Password = 'REDACTED_SMTP_PASSWORD';
        $this->mailer->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
        $this->mailer->Port = 587;
        
        // Default sender
        $this->mailer->setFrom('noreply@rouvoo.com', 'ROUVOO Attendance');
    }
    
    public function sendCheckInNotification($employeeName, $designation, $checkInTime, $employeeEmail = null) {
        if (!$employeeEmail) return false;

        try {
            $this->mailer->clearAddresses();
            $this->mailer->addAddress($employeeEmail);
            // Also CC the admin so you get a copy
            $this->mailer->addCC('your_email@gmail.com');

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
