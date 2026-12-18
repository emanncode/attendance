<?php
require_once __DIR__ . '/../../config/cors.php';
require_once __DIR__ . '/../../config/database.php';

use App\Utils\Validator;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

if (empty($data->username) || empty($data->password)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Username and password are required']);
    exit();
}

try {
    $username = Validator::sanitizeString($data->username);
    $password = $data->password;

    $database = new Database();
    $db = $database->getConnection();

    $query = "SELECT id, username, password FROM admin_users WHERE username = :username LIMIT 1";
    $stmt = $db->prepare($query);
    $stmt->bindParam(':username', $username);
    $stmt->execute();

    if ($stmt->rowCount() === 0) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Invalid username or password']);
        exit();
    }

    $admin = $stmt->fetch();

    if (password_verify($password, $admin['password'])) {
        $token = bin2hex(random_bytes(32));
        $expiryTime = time() + (24 * 60 * 60); // 24 hours
        $expiry = date('Y-m-d H:i:s', $expiryTime);

        $updateQuery = "UPDATE admin_users SET token = :token, token_expiry = :expiry WHERE id = :id";
        $updateStmt = $db->prepare($updateQuery);
        $updateStmt->execute([
            ':token' => $token,
            ':expiry' => $expiry,
            ':id' => $admin['id']
        ]);

        // Set secure cookie
        setcookie('admin_session', $token, [
            'expires' => $expiryTime,
            'path' => '/',
            'domain' => '', // Set to your domain in production
            'secure' => true, // Ensure this is true in production with HTTPS
            'httponly' => true,
            'samesite' => 'Strict',
        ]);

        http_response_code(200);
        echo json_encode([
            'success' => true,
            'message' => 'Login successful',
            'data' => [
                'username' => $admin['username']
            ]
        ]);
    } else {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Invalid username or password']);
    }
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'An internal error occurred. Please try again later.'
    ]);
}
?>
