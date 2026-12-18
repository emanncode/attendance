<?php

declare(strict_types=1);

require_once __DIR__ . '/../bootstrap.php';

use App\Services\EmployeeService;
use App\Utils\ApiException;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

$query = Request::queryString('q', 100);
if ($query === null) {
    throw new ApiException(400, 'Search query must be between 2 and 100 characters', [
        'errors' => ['q' => 'Search query must be between 2 and 100 characters'],
    ]);
}

$database = new Database();
$service = new EmployeeService($database->getConnection());
$employees = $service->searchPublic($query);

Response::success($employees, '', 200, ['count' => count($employees)]);
