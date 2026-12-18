<?php

declare(strict_types=1);

namespace App\Utils;

use RuntimeException;
use Throwable;

class ApiException extends RuntimeException
{
    /** @param array<string, mixed> $details */
    public function __construct(
        private readonly int $status,
        string $message,
        private readonly array $details = [],
        private readonly array $headers = [],
        ?Throwable $previous = null
    ) {
        parent::__construct($message, $status, $previous);
    }

    public function getStatus(): int
    {
        return $this->status;
    }

    /** @return array<string, mixed> */
    public function getDetails(): array
    {
        return $this->details;
    }

    /** @return array<string, string> */
    public function getHeaders(): array
    {
        return $this->headers;
    }
}
