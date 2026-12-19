<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('DELETE');

$session = require_admin_session();

$data = Request::json(16384);
$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$service->deleteRecord($data, $session['admin_id']);

Response::success(null, 'Record deleted successfully');
