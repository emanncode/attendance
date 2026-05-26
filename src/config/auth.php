<?php

require_once __DIR__ . '/database.php';

/**
 * Verify admin session from cookie
 */
function verifyAdminToken() {
    $token = $_COOKIE['admin_session'] ?? null;

    if (!$token) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Unauthorized: No active session']);
        exit();
    }

    $database = new Database();
    $db = $database->getConnection();

    $query = "SELECT id FROM admin_users 
              WHERE token = :token 
              AND token_expiry > NOW() 
              LIMIT 1";
    
    $stmt = $db->prepare($query);
    $stmt->bindParam(':token', $token);
    $stmt->execute();

    if ($stmt->rowCount() === 0) {
        // Clear invalid cookie
        setcookie('admin_session', '', time() - 3600, '/');
        
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Unauthorized: Session expired or invalid']);
        exit();
    }

    return true;
}
