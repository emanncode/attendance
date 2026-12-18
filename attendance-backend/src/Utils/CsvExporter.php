<?php

declare(strict_types=1);

namespace App\Utils;

use RuntimeException;

/**
 * Formula-safe CSV rendering. Values beginning with spreadsheet control
 * characters are prefixed with an apostrophe so spreadsheet software treats
 * them as text rather than formulas.
 */
final class CsvExporter
{
    /** @param list<array<string, mixed>> $records */
    public static function attendance(array $records, bool $includeLocation = false): string
    {
        $stream = fopen('php://temp', 'r+');
        if ($stream === false) {
            throw new RuntimeException('Unable to open temporary CSV stream');
        }

        $headers = [
            'ID',
            'Employee Name',
            'Designation',
            'Date',
            'Check In Time',
            'Check Out Time',
        ];
        if ($includeLocation) {
            $headers = array_merge($headers, [
                'Check In Latitude',
                'Check In Longitude',
                'Check In Accuracy (m)',
                'Check In Captured At',
                'Check Out Latitude',
                'Check Out Longitude',
                'Check Out Accuracy (m)',
                'Check Out Captured At',
            ]);
        }

        fputcsv($stream, $headers, ',', '"', '');

        foreach ($records as $record) {
            $row = [
                self::cell($record['id'] ?? ''),
                self::cell($record['employee_name'] ?? ''),
                self::cell($record['designation'] ?? ''),
                self::cell($record['date'] ?? ''),
                self::cell($record['check_in_time'] ?? ''),
                self::cell($record['check_out_time'] ?? 'Not checked out'),
            ];

            if ($includeLocation) {
                $row = array_merge($row, [
                    self::cell($record['check_in_lat'] ?? ''),
                    self::cell($record['check_in_lng'] ?? ''),
                    self::cell($record['check_in_accuracy_m'] ?? ''),
                    self::cell($record['check_in_captured_at'] ?? ''),
                    self::cell($record['check_out_lat'] ?? ''),
                    self::cell($record['check_out_lng'] ?? ''),
                    self::cell($record['check_out_accuracy_m'] ?? ''),
                    self::cell($record['check_out_captured_at'] ?? ''),
                ]);
            }

            fputcsv($stream, $row, ',', '"', '');
        }

        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);

        if ($csv === false) {
            throw new RuntimeException('Unable to render CSV export');
        }

        return $csv;
    }

    public static function cell(mixed $value): string
    {
        if ($value === null) {
            return '';
        }

        $string = (string) $value;
        // Remove ASCII control characters that can obscure cell content.
        $string = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $string) ?? $string;
        if ($string === '') {
            return '';
        }

        $first = $string[0];
        if (in_array($first, ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $string;
        }

        // Also protect formulas preceded by whitespace, which some spreadsheet
        // importers trim before evaluating the cell.
        if (preg_match('/^\s+[=+\-@]/u', $string) === 1) {
            return "'" . $string;
        }

        return $string;
    }
}
