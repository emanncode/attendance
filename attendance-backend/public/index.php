<?php
/**
 * Central Entry Point & Router
 */

// Load environment and config
require_once __DIR__ . '/../src/config/database.php';
require_once __DIR__ . '/../src/config/cors.php';
require_once __DIR__ . '/../src/Utils/Validator.php';

use App\Utils\Validator;

// Get the request URI and clean it
$requestUri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$requestUri = trim($requestUri, '/');

// Basic routing mapping
// This allows us to keep the internal file structure private
$routes = [
    'check-in.php' => 'api/check-in.php',
    'check-out.php' => 'api/check-out.php',
    'get-employees.php' => 'api/get-employees.php',
    'get-records.php' => 'api/get-records.php',
    
    // Admin routes
    'admin/login.php' => 'api/admin/login.php',
    'admin/add-employee.php' => 'api/admin/add-employee.php',
    'admin/delete-employee.php' => 'api/admin/delete-employee.php',
    'admin/get-all-records.php' => 'api/admin/get-all-records.php',
    'admin/get-employees.php' => 'api/admin/get-employees.php',
    'admin/import-employees.php' => 'api/admin/import-employees.php',
    'admin/export.php' => 'api/admin/export.php',
    'admin/create-record.php' => 'api/admin/create-record.php',
    'admin/delete-record.php' => 'api/admin/delete-record.php',
    'admin/update-record.php' => 'api/admin/update-record.php',
    'admin/send-daily-summary.php' => 'api/admin/send-daily-summary.php',
];

if (array_key_exists($requestUri, $routes)) {
    $targetFile = __DIR__ . '/../src/' . $routes[$requestUri];
    if (file_exists($targetFile)) {
        require_once $targetFile;
        exit();
    }
}

// Fallback for direct matches (e.g. if the URI already matches the path)
$targetFile = __DIR__ . '/../src/api/' . $requestUri;
if (file_exists($targetFile) && is_file($targetFile)) {
    require_once $targetFile;
    exit();
}

// 404 Not Found
http_response_code(404);
echo json_encode(['success' => false, 'message' => 'Endpoint not found']);
