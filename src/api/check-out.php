<?php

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
$today = date('Y-m-d');
$checkOutTime = date('Y-m-d H:i:s');

$database = new Database();
$db = $database->getConnection();

$checkQuery = "SELECT id, check_in_time, check_out_time FROM attendance 
               WHERE employee_name = :name AND date = :today";
$checkStmt = $db->prepare($checkQuery);
$checkStmt->bindParam(':name', $name);
$checkStmt->bindParam(':today', $today);
$checkStmt->execute();

if ($checkStmt->rowCount() === 0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'No check-in record found for today.']);
    exit();
}

$record = $checkStmt->fetch();

if (!empty($record['check_out_time'])) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Already checked out today.']);
    exit();
}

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
        require_once __DIR__ . '/../config/email.php';
        $emailService = new EmailService();
        $emailService->sendCheckOutNotification(
            $name,
            $record['check_in_time'],
            $checkOutTime,
            $formattedDuration,
            $employeeData['email']
        );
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
