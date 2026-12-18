<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('POST');

// POST requires the per-session CSRF token via require_admin_session().
$session = require_admin_session();
admin_auth_service()->revoke($session['session_id'], $session['admin_id']);
clear_admin_cookie();

Response::success(null, 'Logout successful');
