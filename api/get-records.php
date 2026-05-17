<?php
require_once '../config/cors.php';
require_once '../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$name = isset($_GET['name']) ? htmlspecialchars(strip_tags($_GET['name'])) : null;
$date = isset($_GET['date']) ? $_GET['date'] : date('Y-m-d');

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
  // Get all records for today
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
  'count' => count($records),
  'data' => $records
]);
