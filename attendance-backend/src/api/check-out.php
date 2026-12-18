<?php
require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

// Validation
$required = Validator::validateRequired($data, ['name', 'latitude', 'longitude']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => "Missing required field: $required"]);
    exit();
}

if (!Validator::validateLatitude($data->latitude) || !Validator::validateLongitude($data->longitude)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Invalid coordinates provided']);
    exit();
}

$name = Validator::sanitizeString($data->name);
$latitude = floatval($data->latitude);
$longitude = floatval($data->longitude);
$checkOutTime = date('Y-m-d H:i:s');

$database = new Database();
$db = $database->getConnection();

// Fix: Find the latest incomplete attendance record for this employee, 
// regardless of whether it was started today or yesterday (handles midnight crossings)
$checkQuery = "SELECT id, check_in_time, check_out_time FROM attendance 
               WHERE employee_name = :name AND check_out_time IS NULL 
               ORDER BY check_in_time DESC LIMIT 1";
$checkStmt = $db->prepare($checkQuery);
$checkStmt->bindParam(':name', $name);
$checkStmt->execute();

if ($checkStmt->rowCount() === 0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'No active check-in record found. Please check in first.']);
    exit();
}

$record = $checkStmt->fetch();

$updateQuery = "UPDATE attendance 
                SET check_out_time = :check_out_time,
                    check_out_lat = :latitude,
                    check_out_lng = :longitude
                WHERE id = :id";

$stmt = $db->prepare($updateQuery);
$stmt->bindParam(':check_out_time', $checkOutTime);
$stmt->bindParam(':latitude', $latitude);
$stmt->bindParam(':longitude', $longitude);
$stmt->bindParam(':id', $record['id']);

if ($stmt->execute()) {
    $checkIn = new DateTime($record['check_in_time']);
    $checkOut = new DateTime($checkOutTime);
    $duration = $checkIn->diff($checkOut);
    $formattedDuration = $duration->format('%H hours %I minutes');

    // Get email
    $emailQuery = "SELECT email FROM employees WHERE employee_name = :name LIMIT 1";
    $emailStmt = $db->prepare($emailQuery);
    $emailStmt->bindParam(':name', $name);
    $emailStmt->execute();
    $employeeData = $emailStmt->fetch();

    if ($employeeData && $employeeData['email']) {
        try {
            require_once __DIR__ . '/../config/email.php';
            $emailService = new EmailService();
            $emailService->sendCheckOutNotification(
                $name,
                $record['check_in_time'],
                $checkOutTime,
                $formattedDuration,
                $employeeData['email']
            );
        } catch (Throwable $e) {
            error_log('Email configuration error: ' . $e->getMessage());
        }
    }

    http_response_code(200);
    echo json_encode([
        'success' => true,
        'message' => 'Check-out successful!',
        'data' => [
            'id' => $record['id'],
            'name' => $name,
            'duration' => $formattedDuration,
            'check_out_time' => $checkOutTime
        ]
    ]);
} else {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Failed to record check-out']);
}
?>
