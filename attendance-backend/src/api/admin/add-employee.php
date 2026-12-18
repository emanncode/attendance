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

$required = Validator::validateRequired($data, ['employee_name', 'designation']);
if ($required !== true) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Name and designation required']);
    exit();
}

if (isset($data->email) && !empty($data->email) && !Validator::validateEmail($data->email)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Invalid email format']);
    exit();
}

$name = Validator::sanitizeString($data->employee_name);
$designation = Validator::sanitizeString($data->designation);
$email = isset($data->email) ? Validator::sanitizeString($data->email) : null;

$database = new Database();
$db = $database->getConnection();

// First, create employees table if it doesn't exist
$createTable = "CREATE TABLE IF NOT EXISTS employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_designation (employee_name, designation)
)";
$db->exec($createTable);

// Insert employee
$query = "INSERT INTO employees (employee_name, designation, email) 
          VALUES (:name, :designation, :email)";

$stmt = $db->prepare($query);
$stmt->bindParam(':name', $name);
$stmt->bindParam(':designation', $designation);
$stmt->bindParam(':email', $email);

if ($stmt->execute()) {
    echo json_encode([
        'success' => true,
        'message' => 'Employee added successfully',
        'data' => ['id' => $db->lastInsertId()]
    ]);
} else {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Failed to add employee']);
}
?>