<?php

declare(strict_types=1);

/**
 * Central API front controller.
 *
 * Only explicitly listed routes are dispatched. In particular, request paths
 * are never concatenated into filesystem paths.
 */

require_once __DIR__ . '/../src/bootstrap.php';

use App\Utils\Response;

start_api_request();

$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
$path = parse_url(is_string($requestUri) ? $requestUri : '/', PHP_URL_PATH);
if (!is_string($path)) {
    Response::error(400, 'Invalid request path');
}

$route = trim($path, '/');

$routes = [
    // Public attendance endpoints
    'get-employees.php' => 'api/get-employees.php',
    'check-in.php' => 'api/check-in.php',
    'check-out.php' => 'api/check-out.php',

    // Authenticated attendance history
    'get-records.php' => 'api/get-records.php',

    // Admin session lifecycle
    'admin/login.php' => 'api/admin/login.php',
    'admin/session.php' => 'api/admin/session.php',
    'admin/logout.php' => 'api/admin/logout.php',

    // Authenticated admin endpoints
    'admin/add-employee.php' => 'api/admin/add-employee.php',
    'admin/delete-employee.php' => 'api/admin/delete-employee.php',
    'admin/set-employee-pin.php' => 'api/admin/set-employee-pin.php',
    'admin/import-employees.php' => 'api/admin/import-employees.php',
    'admin/get-employees.php' => 'api/admin/get-employees.php',
    'admin/employees.php' => 'api/admin/employees.php',
    'admin/get-all-records.php' => 'api/admin/get-all-records.php',
    'admin/create-record.php' => 'api/admin/create-record.php',
    'admin/update-record.php' => 'api/admin/update-record.php',
    'admin/delete-record.php' => 'api/admin/delete-record.php',
    'admin/attendance-audit.php' => 'api/admin/attendance-audit.php',
    'admin/export.php' => 'api/admin/export.php',
    'admin/send-daily-summary.php' => 'api/admin/send-daily-summary.php',
];

if (!array_key_exists($route, $routes)) {
    Response::error(404, 'Endpoint not found');
}

$targetFile = __DIR__ . '/../src/' . $routes[$route];
if (!is_file($targetFile)) {
    error_log('Mapped API endpoint file is missing: ' . $targetFile);
    Response::error(500, 'Internal server error occurred.');
}

require_once $targetFile;
