<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\ApiException;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');
require_admin_session();

$attendanceId = Request::queryInt('id');
if ($attendanceId === null) {
    throw new ApiException(400, 'Query parameter id is required');
}

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$entries = $service->queryAuditHistory($attendanceId);

Response::success($entries, '', 200, ['count' => count($entries)]);
