<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\ApiException;
use App\Utils\Clock;
use DateTimeImmutable;
use PDO;

/**
 * Database-backed fixed-window rate limiting. A bucket is identified by a
 * scope and a hashed key (for example employee id or client IP).
 */
final class RateLimiter
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function assertAllowed(string $scope, string $identifier, int $maxAttempts, int $windowSeconds): void
    {
        $now = Clock::now();
        $row = $this->findBucket($scope, $identifier);

        if ($row === null) {
            return;
        }

        $windowStart = new DateTimeImmutable((string) $row['window_started_at'], app_timezone());
        $windowEnds = $windowStart->modify("+{$windowSeconds} seconds");
        if ((int) $row['attempts'] >= $maxAttempts && $windowEnds > $now) {
            $retryAfter = max(1, $windowEnds->getTimestamp() - $now->getTimestamp());
            throw new ApiException(
                429,
                'Too many attempts. Please try again later.',
                ['errors' => ['rate_limit' => 'Too many attempts. Please try again later.']],
                ['Retry-After' => (string) $retryAfter]
            );
        }
    }

    public function recordFailure(string $scope, string $identifier, int $windowSeconds): void
    {
        $now = Clock::now()->format('Y-m-d H:i:s');
        $cutoff = Clock::now()->modify("-{$windowSeconds} seconds")->format('Y-m-d H:i:s');

        $sql = 'INSERT INTO rate_limits (scope, identifier_hash, attempts, window_started_at)
                VALUES (:scope, :identifier_hash, 1, :now_insert)
                ON DUPLICATE KEY UPDATE
                    attempts = IF(window_started_at <= :cutoff, 1, attempts + 1),
                    window_started_at = IF(window_started_at <= :cutoff, :now_reset, window_started_at)';

        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            ':scope' => $scope,
            ':identifier_hash' => $this->hashIdentifier($identifier),
            ':now_insert' => $now,
            ':cutoff' => $cutoff,
            ':now_reset' => $now,
        ]);
    }

    public function clear(string $scope, string $identifier): void
    {
        $stmt = $this->db->prepare('DELETE FROM rate_limits WHERE scope = :scope AND identifier_hash = :identifier_hash');
        $stmt->execute([
            ':scope' => $scope,
            ':identifier_hash' => $this->hashIdentifier($identifier),
        ]);
    }

    /** @return array<string, mixed>|null */
    private function findBucket(string $scope, string $identifier): ?array
    {
        $stmt = $this->db->prepare(
            'SELECT attempts, window_started_at FROM rate_limits WHERE scope = :scope AND identifier_hash = :identifier_hash LIMIT 1'
        );
        $stmt->execute([
            ':scope' => $scope,
            ':identifier_hash' => $this->hashIdentifier($identifier),
        ]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    private function hashIdentifier(string $identifier): string
    {
        return hash('sha256', $identifier);
    }
}
