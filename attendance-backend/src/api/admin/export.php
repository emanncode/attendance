<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();

use App\Utils\Validator;

$startDate = isset($_GET['start_date']) ? Validator::sanitizeString($_GET['start_date']) : null;
$endDate = isset($_GET['end_date']) ? Validator::sanitizeString($_GET['end_date']) : null;

$database = new Database();
$db = $database->getConnection();

$query = "SELECT * FROM attendance WHERE 1=1";

if ($startDate && $endDate) {
  $query .= " AND date BETWEEN :start_date AND :end_date";
}

$query .= " ORDER BY date DESC, check_in_time DESC";

$stmt = $db->prepare($query);

if ($startDate && $endDate) {
  $stmt->bindParam(':start_date', $startDate);
  $stmt->bindParam(':end_date', $endDate);
}

$stmt->execute();
$records = $stmt->fetchAll();

header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename=attendance_records_' . date('Y-m-d') . '.csv');

$output = fopen('php://output', 'w');

fputcsv($output, [
  'ID',
  'Employee Name',
  'Designation',
  'Date',
  'Check In Time',
  'Check Out Time',
  'Check In Location (Lat, Lng)',
  'Check Out Location (Lat, Lng)'
]);

foreach ($records as $record) {
  fputcsv($output, [
    $record['id'],
    $record['employee_name'],
    $record['designation'],
    $record['date'],
    $record['check_in_time'],
    $record['check_out_time'] ?? 'Not checked out',
    $record['check_in_lat'] . ', ' . $record['check_in_lng'],
    ($record['check_out_lat'] && $record['check_out_lng'])
      ? $record['check_out_lat'] . ', ' . $record['check_out_lng']
      : 'N/A'
  ]);
}

fclose($output);
exit();
?>