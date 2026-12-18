<?php

declare(strict_types=1);

// Backwards-compatible entry point for code that required config/email.php.
require_once __DIR__ . '/../Services/EmailService.php';
require_once __DIR__ . '/../Services/EmailNotificationGateway.php';

class_alias(\App\Services\EmailService::class, 'EmailService');
