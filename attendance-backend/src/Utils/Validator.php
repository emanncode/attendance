<?php

namespace App\Utils;

class Validator {
    /**
     * Validate required fields
     */
    public static function validateRequired($data, $fields) {
        foreach ($fields as $field) {
            if (!isset($data->$field) || (is_string($data->$field) && trim($data->$field) === '')) {
                return $field;
            }
        }
        return true;
    }

    /**
     * Validate latitude
     */
    public static function validateLatitude($lat) {
        $lat = floatval($lat);
        return $lat >= -90 && $lat <= 90;
    }

    /**
     * Validate longitude
     */
    public static function validateLongitude($lng) {
        $lng = floatval($lng);
        return $lng >= -180 && $lng <= 180;
    }

    /**
     * Sanitize string input
     */
    public static function sanitizeString($str) {
        return htmlspecialchars(strip_tags(trim($str)));
    }

    /**
     * Validate email
     */
    public static function validateEmail($email) {
        return filter_var($email, FILTER_VALIDATE_EMAIL);
    }
}
