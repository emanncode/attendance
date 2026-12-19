<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\EmployeeService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

$session = require_admin_session();

$data = Request::json(32768);
$database = new Database();
$result = (new EmployeeService($database->getConnection()))->add($data, $session['admin_id']);

Response::success(
    ['id' => $result['id'], 'reactivated' => $result['reactivated']],
    $result['reactivated'] ? 'Employee reactivated successfully' : 'Employee added successfully',
    201
);
