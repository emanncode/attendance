<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

require_admin_session();

$filters = [
    'start_date' => Request::queryString('start_date', 10),
    'end_date' => Request::queryString('end_date', 10),
    'employee_name' => Request::queryString('employee_name', 255),
    'employee_id' => Request::queryInt('employee_id', 1),
];

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$records = $service->queryRecords($filters);

Response::success($records, '', 200, ['count' => count($records)]);
