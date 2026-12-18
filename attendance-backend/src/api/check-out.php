<?php

declare(strict_types=1);

require_once __DIR__ . '/../bootstrap.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

$data = Request::json();
$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$result = $service->checkOut($data, client_ip());

Response::success($result, 'Check-out successful!', 200);
