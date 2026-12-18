<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

require_admin_session();

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$employees = $service->listRecordedEmployees();

Response::success($employees, 'Employees fetched from attendance records', 200, ['count' => count($employees)]);
