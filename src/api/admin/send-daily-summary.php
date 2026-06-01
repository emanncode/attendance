<?php
require_once __DIR__ . '/../../config/auth.php';
verifyAdminToken();
require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/../../config/email.php';

$database = new Database();
$db = $database->getConnection();

// Get today's stats
$today = date('Y-m-d');
$query = "SELECT COUNT(*) as total,
          SUM(CASE WHEN TIME(check_in_time) <= '10:30:00' THEN 1 ELSE 0 END) as on_time,
          SUM(CASE WHEN TIME(check_in_time) > '10:30:00' THEN 1 ELSE 0 END) as late
          FROM attendance 
          WHERE date = :date";

$stmt = $db->prepare($query);
$stmt->bindParam(':date', $today);
$stmt->execute();
$stats = $stmt->fetch();

// Get admin email from admin_users table or config
$adminEmail = 'your_email@gmail.com'; // Change to official work email

$emailService = new EmailService();
$emailService->sendDailySummaryToAdmin(
    $adminEmail,
    $today,
    $stats['total'],
    $stats['on_time'],
    $stats['late']
);

echo json_encode(['success' => true, 'message' => 'Daily summary sent']);
