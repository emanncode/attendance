<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

try {
    $database = new Database();
    $db = $database->getConnection();

    // Get unique employees from attendance
    $query = "SELECT DISTINCT employee_name, designation 
              FROM attendance 
              ORDER BY employee_name ASC";

    $stmt = $db->prepare($query);
    $stmt->execute();
    $employees = $stmt->fetchAll();

    echo json_encode([
        'success' => true,
        'message' => 'Employees fetched from attendance records',
        'data' => $employees
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Database error: ' . $e->getMessage()
    ]);
}
