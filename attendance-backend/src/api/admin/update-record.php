<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'PUT') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

$required = Validator::validateRequired($data, ['id']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Record ID required']);
    exit();
}

$id = intval($data->id);
$check_in_time = isset($data->check_in_time) ? $data->check_in_time : null;
$check_out_time = isset($data->check_out_time) ? $data->check_out_time : null;

$database = new Database();
$db = $database->getConnection();

$query = "UPDATE attendance SET ";
$updates = [];
$params = [':id' => $id];

if ($check_in_time !== null) {
    $updates[] = "check_in_time = :check_in_time";
    $params[':check_in_time'] = $check_in_time;
}

if ($check_out_time !== null) {
    $updates[] = "check_out_time = :check_out_time";
    $params[':check_out_time'] = $check_out_time;
}

if (empty($updates)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'No fields to update']);
    exit();
}

$query .= implode(', ', $updates) . " WHERE id = :id";

$stmt = $db->prepare($query);

if ($stmt->execute($params)) {
    echo json_encode([
        'success' => true,
        'message' => 'Record updated successfully'
    ]);
} else {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Failed to update record'
    ]);
}
