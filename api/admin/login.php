<?php
require_once '../../config/cors.php';
require_once '../../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['success' => false, 'message' => 'Method not allowed']);
  exit();
}

$data = json_decode(file_get_contents("php://input"));

if (empty($data->username) || empty($data->password)) {
  http_response_code(400);
  echo json_encode([
    'success' => false,
    'message' => 'Username and password are required'
  ]);
  exit();
}

$username = htmlspecialchars(strip_tags($data->username));
$password = $data->password;

$database = new Database();
$db = $database->getConnection();

$query = "SELECT id, username, password FROM admin_users WHERE username = :username LIMIT 1";
$stmt = $db->prepare($query);
$stmt->bindParam(':username', $username);
$stmt->execute();

if ($stmt->rowCount() === 0) {
  http_response_code(401);
  echo json_encode([
    'success' => false,
    'message' => 'Invalid username or password'
  ]);
  exit();
}

$admin = $stmt->fetch();

if (password_verify($password, $admin['password'])) {
  $token = bin2hex(random_bytes(32));

  http_response_code(200);
  echo json_encode([
    'success' => true,
    'message' => 'Login successful',
    'data' => [
      'username' => $admin['username'],
      'token' => $token
    ]
  ]);
} else {
  http_response_code(401);
  echo json_encode([
    'success' => false,
    'message' => 'Invalid username or password'
  ]);
}
