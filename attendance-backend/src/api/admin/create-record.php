<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

$session = require_admin_session();

$data = Request::json(32768);
$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$record = $service->createRecord($data, $session['admin_id']);

Response::success($record, 'Record created successfully', 201);
