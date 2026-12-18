<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Validator;

start_api_request();
Request::requireMethod('POST');

$data = Request::json(16384);

$username = Validator::requiredString($data, 'username', 1, 100);
if (!array_key_exists('password', $data) || !is_string($data['password']) || $data['password'] === '') {
    Validator::fail('password', 'Missing required field: password');
}
if (strlen($data['password']) > 1024) {
    Validator::fail('password', "Field 'password' is too long");
}
$password = $data['password'];

$result = admin_auth_service()->login(
    $username,
    $password,
    client_ip(),
    (string) ($_SERVER['HTTP_USER_AGENT'] ?? '')
);

$expiresTimestamp = (new DateTimeImmutable($result['expires_at'], app_timezone()))->getTimestamp();
set_admin_cookie($result['token'], $expiresTimestamp);

Response::success([
    'username' => $result['username'],
    'csrf_token' => $result['csrf_token'],
    'expires_at' => $result['expires_at'],
], 'Login successful');
