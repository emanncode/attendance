<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

// Attendance records are administrator-only. The public site only needs the
// limited employee autocomplete from /get-employees.php.
require_admin_session();

$employeeName = Request::queryString('name', 255);
$date = Request::queryString('date', 10);

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$records = $service->recordsForEmployeeOrDate($employeeName, $date);

Response::success($records, 'Attendance records fetched successfully', 200, ['count' => count($records)]);
