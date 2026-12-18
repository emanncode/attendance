<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Utils\Clock;
use App\Utils\CsvExporter;
use App\Utils\Request;

start_api_request();
Request::requireMethod('GET');

require_admin_session();

$filters = [
    'start_date' => Request::queryString('start_date', 10),
    'end_date' => Request::queryString('end_date', 10),
    'employee_name' => Request::queryString('employee_name', 255),
    'employee_id' => Request::queryInt('employee_id', 1),
];
$includeLocation = Request::queryFlag('include_location');

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$records = $service->queryRecords($filters);
$csv = CsvExporter::attendance($records, $includeLocation);

$filename = 'attendance_records_' . Clock::today() . '.csv';
header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="' . $filename . '"');
header('Content-Length: ' . strlen($csv));
echo $csv;
exit;
