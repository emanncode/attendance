<?php
require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

try {
    $database = new Database();
    $db = $database->getConnection();

    // Create employees table if not exists (to avoid errors on first run)
    $createTable = "CREATE TABLE IF NOT EXISTS employees (
        id INT AUTO_INCREMENT PRIMARY KEY,
        employee_name VARCHAR(255) NOT NULL,
        designation VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_employee_designation (employee_name, designation)
    )";
    $db->exec($createTable);

    // Get from employees table (master list)
    $query = "SELECT employee_name, designation, email 
              FROM employees 
              ORDER BY employee_name ASC";

    $stmt = $db->prepare($query);
    $stmt->execute();
    $employees = $stmt->fetchAll();

    echo json_encode([
        'success' => true,
        'message' => 'Employees fetched successfully',
        'data' => $employees
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Database error: ' . $e->getMessage()
    ]);
}
?>
