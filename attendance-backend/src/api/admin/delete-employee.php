<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'DELETE') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

$required = Validator::validateRequired($data, ['employee_name']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Employee name required']);
    exit();
}

$name = Validator::sanitizeString($data->employee_name);
$database = new Database();
$db = $database->getConnection();

$query = "DELETE FROM employees WHERE employee_name = :name";
$stmt = $db->prepare($query);
$stmt->bindParam(':name', $name);

if ($stmt->execute()) {
    echo json_encode(['success' => true, 'message' => 'Employee deleted successfully']);
} else {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Failed to delete employee']);
}
