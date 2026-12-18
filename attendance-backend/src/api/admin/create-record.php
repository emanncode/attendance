<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

$required = Validator::validateRequired($data, ['employee_name', 'designation', 'date', 'check_in_time']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'message' => 'Missing required fields'
    ]);
    exit();
}

$name = Validator::sanitizeString($data->employee_name);
$designation = Validator::sanitizeString($data->designation);
$date = $data->date;
$check_in_time = $data->check_in_time;
$check_out_time = isset($data->check_out_time) ? $data->check_out_time : null;
$check_in_lat = isset($data->check_in_lat) ? floatval($data->check_in_lat) : 0.0;
$check_in_lng = isset($data->check_in_lng) ? floatval($data->check_in_lng) : 0.0;
$check_out_lat = isset($data->check_out_lat) ? floatval($data->check_out_lat) : null;
$check_out_lng = isset($data->check_out_lng) ? floatval($data->check_out_lng) : null;

$database = new Database();
$db = $database->getConnection();

$query = "INSERT INTO attendance 
          (employee_name, designation, date, check_in_time, check_out_time, 
           check_in_lat, check_in_lng, check_out_lat, check_out_lng) 
          VALUES (:name, :designation, :date, :check_in_time, :check_out_time,
                  :check_in_lat, :check_in_lng, :check_out_lat, :check_out_lng)";

$stmt = $db->prepare($query);
$stmt->bindParam(':name', $name);
$stmt->bindParam(':designation', $designation);
$stmt->bindParam(':date', $date);
$stmt->bindParam(':check_in_time', $check_in_time);
$stmt->bindParam(':check_out_time', $check_out_time);
$stmt->bindParam(':check_in_lat', $check_in_lat);
$stmt->bindParam(':check_in_lng', $check_in_lng);
$stmt->bindParam(':check_out_lat', $check_out_lat);
$stmt->bindParam(':check_out_lng', $check_out_lng);

if ($stmt->execute()) {
    http_response_code(201);
    echo json_encode([
        'success' => true,
        'message' => 'Record created successfully',
        'data' => ['id' => $db->lastInsertId()]
    ]);
} else {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Failed to create record'
    ]);
}
