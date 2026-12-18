<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Services\AttendanceService;
use App\Services\NotificationGatewayFactory;
use App\Utils\ApiException;
use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

// POST requires the per-session CSRF token via require_admin_session().
require_admin_session();

$database = new Database();
$service = AttendanceService::fromEnvironment($database->getConnection());
$stats = $service->dailyStats();

$sent = NotificationGatewayFactory::fromEnvironment()->sendDailySummary(
    $stats['date'],
    $stats['total'],
    $stats['on_time'],
    $stats['late']
);
if (!$sent) {
    throw new ApiException(502, 'Failed to send daily summary. Check email configuration and server logs.');
}

Response::success($stats, 'Daily summary sent');
