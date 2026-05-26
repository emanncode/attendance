<?php
require_once '../config/cors.php';
require_once '../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$data = json_decode(file_get_contents("php://input"));

if (
  empty($data->name) || empty($data->designation) ||
  !isset($data->latitude) || !isset($data->longitude)
) {
  http_response_code(400);
  echo json_encode([
    'success' => false,
    'message' => 'Missing required fields: name, designation, latitude, longitude'
  ]);
  exit();
}

$name = htmlspecialchars(strip_tags($data->name));
$designation = htmlspecialchars(strip_tags($data->designation));
$latitude = floatval($data->latitude);
$longitude = floatval($data->longitude);
$today = date('Y-m-d');
$checkInTime = date('Y-m-d H:i:s');

$database = new Database();
$db = $database->getConnection();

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
    echo json_encode([
      'success' => false,
      'message' => 'You have already checked in today. Please check out first.'
    ]);
    exit();
  } else {
    http_response_code(400);
    echo json_encode([
      'success' => false,
      'message' => 'You have already completed attendance for today.'
    ]);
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
  $emailQuery = "SELECT email FROM employees WHERE employee_name = :name LIMIT 1";
    $emailStmt = $db->prepare($emailQuery);
    $emailStmt->bindParam(':name', $name);
    $emailStmt->execute();
    $employeeData = $emailStmt->fetch();
    
    // Send email notification
    if ($employeeData && $employeeData['email']) {
        require_once '../config/email.php';
        $emailService = new EmailService();
        $emailService->sendCheckInNotification(
            $name,
            $designation,
            date('Y-m-d H:i:s'),
            $employeeData['email']
        );
    }
  http_response_code(201);
  echo json_encode([
    'success' => true,
    'message' => 'Check-in successful!',
    'data' => [
      'id' => $db->lastInsertId(),
      'name' => $name,
      'designation' => $designation,
      'check_in_time' => $checkInTime,
      'location' => [
        'latitude' => $latitude,
        'longitude' => $longitude
      ]
    ]
  ]);
} else {
  http_response_code(500);
  echo json_encode([
    'success' => false,
    'message' => 'Failed to check in. Please try again.'
  ]);
}