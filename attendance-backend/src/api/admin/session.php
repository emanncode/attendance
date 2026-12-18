<?php

declare(strict_types=1);

require_once __DIR__ . '/../../config/auth.php';

use App\Utils\Request;
use App\Utils\Response;

start_api_request();
Request::requireMethod('GET');

$session = require_admin_session();

Response::success([
    'username' => $session['username'],
    'csrf_token' => $session['csrf_token'],
    'expires_at' => $session['expires_at'],
], 'Session active');
