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

    public function consumeAttempt(string $scope, string $identifier, int $maxAttempts, int $windowSeconds): void
    {
        $now = Clock::now();
        $nowString = $now->format('Y-m-d H:i:s');
        $identifierHash = $this->hashIdentifier($identifier);
        $retryAfter = null;

        // Commit bucket creation as a single autocommit statement before the
        // locking transaction. Keeping this insert inside the transaction lets
        // simultaneous first-use requests deadlock on InnoDB insert locks.
        $insert = $this->db->prepare(
            'INSERT IGNORE INTO rate_limits (scope, identifier_hash, attempts, window_started_at)
             VALUES (:scope, :identifier_hash, 0, :window_started_at)'
        );
        for ($insertAttempt = 0; ; $insertAttempt++) {
            try {
                $insert->execute([
                    ':scope' => $scope,
                    ':identifier_hash' => $identifierHash,
                    ':window_started_at' => $nowString,
                ]);
                break;
            } catch (PDOException $e) {
                if (!$this->isRetryableLockError($e) || $insertAttempt >= 4) {
                    throw $e;
                }
                usleep(random_int(1000, 5000) * ($insertAttempt + 1));
            }
        }

        for ($attempt = 0; ; $attempt++) {
            try {
                $this->db->beginTransaction();
                // The locking read and increment happen before credentials are checked.
                $select = $this->db->prepare(
                    'SELECT attempts, window_started_at
                     FROM rate_limits
                     WHERE scope = :scope AND identifier_hash = :identifier_hash
                     FOR UPDATE'
                );
                $select->execute([
                    ':scope' => $scope,
                    ':identifier_hash' => $identifierHash,
                ]);
                $row = $select->fetch();
                if (!is_array($row)) {
                    throw new \RuntimeException('Rate limit bucket could not be created');
                }

                $now = Clock::now();
                $windowStart = new DateTimeImmutable((string) $row['window_started_at'], app_timezone());
                $windowEnds = $windowStart->modify("+{$windowSeconds} seconds");
                $attempts = (int) $row['attempts'];
                if ($windowEnds <= $now) {
                    $windowStart = $now;
                    $windowEnds = $now->modify("+{$windowSeconds} seconds");
                    $attempts = 0;
                }

                $retryAfter = null;
                if ($attempts >= $maxAttempts) {
                    $retryAfter = max(1, $windowEnds->getTimestamp() - $now->getTimestamp());
                } else {
                    $update = $this->db->prepare(
                        'UPDATE rate_limits
                         SET attempts = :attempts, window_started_at = :window_started_at
                         WHERE scope = :scope AND identifier_hash = :identifier_hash'
                    );
                    $update->execute([
                        ':attempts' => $attempts + 1,
                        ':window_started_at' => $windowStart->format('Y-m-d H:i:s'),
                        ':scope' => $scope,
                        ':identifier_hash' => $identifierHash,
                    ]);
                }

                $this->db->commit();
                break;
            } catch (PDOException $e) {
                if ($this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                if (!$this->isRetryableLockError($e) || $attempt >= 4) {
                    throw $e;
                }
                usleep(random_int(1000, 5000) * ($attempt + 1));
            } catch (\Throwable $e) {
                if ($this->db->inTransaction()) {
                    $this->db->rollBack();
                }
                throw $e;
            }
        }

        if ($retryAfter !== null) {
            throw new ApiException(
                429,
                'Too many attempts. Please try again later.',
                ['errors' => ['rate_limit' => 'Too many attempts. Please try again later.']],
                ['Retry-After' => (string) $retryAfter]
            );
        }
    }

    public function clear(string $scope, string $identifier): void
    {
        $stmt = $this->db->prepare('DELETE FROM rate_limits WHERE scope = :scope AND identifier_hash = :identifier_hash');
        $stmt->execute([
            ':scope' => $scope,
            ':identifier_hash' => $this->hashIdentifier($identifier),
        ]);
    }
    private function hashIdentifier(string $identifier): string
    {
        return hash('sha256', $identifier);
    }

    private function isRetryableLockError(PDOException $exception): bool
    {
        return (string) $exception->getCode() === '40001'
            || in_array((int) ($exception->errorInfo[1] ?? 0), [1205, 1213], true);
    }
}
