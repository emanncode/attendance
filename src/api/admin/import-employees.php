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

if (empty($data->employees) || !is_array($data->employees)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Invalid data format']);
    exit();
}

$database = new Database();
$db = $database->getConnection();

// Create table if not exists
$createTable = "CREATE TABLE IF NOT EXISTS employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employee_name VARCHAR(255) NOT NULL,
    designation VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_designation (employee_name, designation)
)";
$db->exec($createTable);

$imported = 0;
$skipped = 0;
$errors = [];

foreach ($data->employees as $employee) {
    $required = Validator::validateRequired($employee, ['employee_name', 'designation']);
    if ($required !== true) {
        $errors[] = "Skipped row: missing $required";
        $skipped++;
        continue;
    }

    $name = Validator::sanitizeString($employee->employee_name);
    $designation = Validator::sanitizeString($employee->designation);
    $email = isset($employee->email) ? Validator::sanitizeString($employee->email) : null;

    if ($email && !Validator::validateEmail($email)) {
        $errors[] = "Skipped row: invalid email format for $name";
        $skipped++;
        continue;
    }

    $query = "INSERT INTO employees (employee_name, designation, email) 
              VALUES (:name, :designation, :email)
              ON DUPLICATE KEY UPDATE email = VALUES(email)";

    $stmt = $db->prepare($query);
    $stmt->bindParam(':name', $name);
    $stmt->bindParam(':designation', $designation);
    $stmt->bindParam(':email', $email);

    try {
        if ($stmt->execute() && $stmt->rowCount() > 0) {
            $imported++;
        } else {
            $skipped++;
        }
    } catch (PDOException $e) {
        $errors[] = "Error importing $name: " . $e->getMessage();
        $skipped++;
    }
}

echo json_encode([
    'success' => true,
    'message' => "Import complete: $imported added/updated, $skipped skipped",
    'data' => [
        'imported' => $imported,
        'skipped' => $skipped,
        'errors' => $errors
    ]
]);
?>