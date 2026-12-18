<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\EmployeeService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('DELETE');

require_admin_session();

$data = Request::json(16384);
$database = new Database();
(new EmployeeService($database->getConnection()))->deactivate($data);

Response::success(null, 'Employee deactivated successfully');
