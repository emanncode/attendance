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

$required = Validator::validateRequired($data, ['id']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Record ID required']);
    exit();
}

$id = intval($data->id);

$database = new Database();
$db = $database->getConnection();

$query = "DELETE FROM attendance WHERE id = :id";
$stmt = $db->prepare($query);
$stmt->bindParam(':id', $id);

if ($stmt->execute()) {
    echo json_encode([
        'success' => true,
        'message' => 'Record deleted successfully'
    ]);
} else {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Failed to delete record'
    ]);
}
