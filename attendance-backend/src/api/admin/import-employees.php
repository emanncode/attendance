<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\EmployeeService;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

$session = require_admin_session();

$data = Request::json(4_194_304);
$database = new Database();
$result = (new EmployeeService($database->getConnection()))->import($data, $session['admin_id']);

Response::success(
    $result,
    "Import complete: {$result['imported']} added/updated, {$result['skipped']} skipped"
);
