<?php
require_once '../config/cors.php';
require_once '../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$data = json_decode(file_get_contents("php://input"));

if (empty($data->name) || !isset($data->latitude) || !isset($data->longitude)) {
  http_response_code(400);
  echo json_encode([
    'success' => false,
    'message' => 'Missing required fields: name, latitude, longitude'
  ]);
  exit();
}

$name = htmlspecialchars(strip_tags($data->name));
$latitude = floatval($data->latitude);
$longitude = floatval($data->longitude);
$today = date('Y-m-d');
$checkOutTime = date('Y-m-d H:i:s');

$database = new Database();
$db = $database->getConnection();

// Find today's check-in record
$checkQuery = "SELECT id, check_in_time, check_out_time 
               FROM attendance 
               WHERE employee_name = :name AND date = :today";
$checkStmt = $db->prepare($checkQuery);
$checkStmt->bindParam(':name', $name);
$checkStmt->bindParam(':today', $today);
$checkStmt->execute();

if ($checkStmt->rowCount() === 0) {
  http_response_code(400);
  echo json_encode([
    'success' => false,
    'message' => 'No check-in record found for today. Please check in first.'
  ]);
  exit();
}

$record = $checkStmt->fetch();

// Check if already checked out
if (!empty($record['check_out_time'])) {
  http_response_code(400);
  echo json_encode([
    'success' => false,
    'message' => 'You have already checked out today.'
  ]);
  exit();
}

// Update with check-out information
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
  //
  $checkIn = new DateTime($record['check_in_time']);
  $checkOut = new DateTime($checkOutTime);
  $duration = $checkIn->diff($checkOut);

  http_response_code(200);
  echo json_encode([
    'success' => true,
    'message' => 'Check-out successful!',
    'data' => [
      'id' => $record['id'],
      'name' => $name,
      'check_in_time' => $record['check_in_time'],
      'check_out_time' => $checkOutTime,
      'duration' => $duration->format('%H hours %I minutes'),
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
    'message' => 'Failed to check out. Please try again.'
  ]);
}
