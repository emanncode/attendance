<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\EmployeeService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

require_admin_session();

$database = new Database();
$service = new EmployeeService($database->getConnection());
$employees = $service->listAdmin();

Response::success($employees, '', 200, ['count' => count($employees)]);
