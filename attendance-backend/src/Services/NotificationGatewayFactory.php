<?php

declare(strict_types=1);

namespace App\Services;

final class NotificationGatewayFactory
{
    /**
     * Build the notification gateway for a request. Setting
     * EMAIL_DELIVERY_ENABLED=false guarantees no outbound mail is attempted.
     */
    public static function fromEnvironment(): NotificationGateway
    {
        if (!env_bool('EMAIL_DELIVERY_ENABLED', true)) {
            return new DisabledNotificationGateway();
        }

        return new EmailNotificationGateway();
    }
}
