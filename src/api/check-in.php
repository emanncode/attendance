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
$required = Validator::validateRequired($data, ['name', 'designation', 'latitude', 'longitude']);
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
$designation = Validator::sanitizeString($data->designation);
$latitude = floatval($data->latitude);
$longitude = floatval($data->longitude);
$today = date('Y-m-d');
$checkInTime = date('Y-m-d H:i:s');

$database = new Database();
$db = $database->getConnection();

// Check if already checked in today (UTC)
$checkQuery = "SELECT id, check_out_time FROM attendance 
               WHERE employee_name = :name AND date = :today";
$checkStmt = $db->prepare($checkQuery);
$checkStmt->bindParam(':name', $name);
$checkStmt->bindParam(':today', $today);
$checkStmt->execute();

if ($checkStmt->rowCount() > 0) {
    $existing = $checkStmt->fetch();
    if (empty($existing['check_out_time'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Already checked in today. Please check out first.']);
        exit();
    } else {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Attendance already completed for today.']);
        exit();
    }
}

$query = "INSERT INTO attendance 
          (employee_name, designation, check_in_time, check_in_lat, check_in_lng, date) 
          VALUES (:name, :designation, :check_in_time, :latitude, :longitude, :date)";

$stmt = $db->prepare($query);
$stmt->bindParam(':name', $name);
$stmt->bindParam(':designation', $designation);
$stmt->bindParam(':check_in_time', $checkInTime);
$stmt->bindParam(':latitude', $latitude);
$stmt->bindParam(':longitude', $longitude);
$stmt->bindParam(':date', $today);

if ($stmt->execute()) {
    // Get employee email
    $emailQuery = "SELECT email FROM employees WHERE employee_name = :name LIMIT 1";
    $emailStmt = $db->prepare($emailQuery);
    $emailStmt->bindParam(':name', $name);
    $emailStmt->execute();
    $employeeData = $emailStmt->fetch();
    
    if ($employeeData && $employeeData['email']) {
        try {
            require_once __DIR__ . '/../config/email.php';
            $emailService = new EmailService();
            $emailService->sendCheckInNotification(
                $name,
                $designation,
                $checkInTime,
                $employeeData['email']
            );
        } catch (Throwable $e) {
            error_log('Email configuration error: ' . $e->getMessage());
        }
    }

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'message' => 'Check-in successful!',
        'data' => [
            'id' => $db->lastInsertId(),
            'name' => $name,
            'check_in_time' => $checkInTime
        ]
    ]);
} else {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Failed to record check-in']);
}
?>
