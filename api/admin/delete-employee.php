<?php
require_once '../../config/cors.php';
require_once '../../config/database.php';
require_once '../../config/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'DELETE') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

verifyAdminToken();

$data = json_decode(file_get_contents("php://input"));

if (empty($data->employee_name)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Employee name required']);
    exit();
}

$name = $data->employee_name;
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
