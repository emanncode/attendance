<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$startDate = isset($_GET['start_date']) ? Validator::sanitizeString($_GET['start_date']) : null;
$endDate = isset($_GET['end_date']) ? Validator::sanitizeString($_GET['end_date']) : null;
$employeeName = isset($_GET['employee_name']) ? Validator::sanitizeString($_GET['employee_name']) : null;

$database = new Database();
$db = $database->getConnection();

$query = "SELECT * FROM attendance WHERE 1=1";

if ($startDate && $endDate) {
  $query .= " AND date BETWEEN :start_date AND :end_date";
}

if ($employeeName) {
  $query .= " AND employee_name LIKE :employee_name";
}

$query .= " ORDER BY date DESC, check_in_time DESC";

$stmt = $db->prepare($query);

if ($startDate && $endDate) {
  $stmt->bindParam(':start_date', $startDate);
  $stmt->bindParam(':end_date', $endDate);
}

if ($employeeName) {
  $searchTerm = "%{$employeeName}%";
  $stmt->bindParam(':employee_name', $searchTerm);
}

$stmt->execute();
$records = $stmt->fetchAll();

echo json_encode([
  'success' => true,
  'count' => count($records),
  'data' => $records
]);
