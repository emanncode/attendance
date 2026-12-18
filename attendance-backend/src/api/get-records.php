<?php
require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$name = isset($_GET['name']) ? htmlspecialchars(strip_tags($_GET['name'])) : null;
// Default to UTC today's date if not provided
$date = isset($_GET['date']) ? $_GET['date'] : date('Y-m-d');

try {
    $database = new Database();
    $db = $database->getConnection();

    if ($name) {
        // Get records for specific employee
        $query = "SELECT * FROM attendance 
                  WHERE employee_name = :name 
                  ORDER BY date DESC, check_in_time DESC 
                  LIMIT 30";
        $stmt = $db->prepare($query);
        $stmt->bindParam(':name', $name);
    } else {
        // Get all records for the specified date
        $query = "SELECT * FROM attendance 
                  WHERE date = :date 
                  ORDER BY check_in_time DESC";
        $stmt = $db->prepare($query);
        $stmt->bindParam(':date', $date);
    }

    $stmt->execute();
    $records = $stmt->fetchAll();

    echo json_encode([
        'success' => true,
        'message' => 'Attendance records fetched successfully',
        'count' => count($records),
        'data' => $records
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Database error: ' . $e->getMessage()
    ]);
}
?>
