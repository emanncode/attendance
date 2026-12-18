<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\ApiException;
use App\Utils\Clock;
use DateTimeImmutable;
use PDO;

/**
 * Administrator sessions are random bearer tokens stored only as SHA-256
 * hashes. They expire absolutely, idle out, and can be revoked server-side.
 */
final class AdminAuthService
{
    public const COOKIE_NAME = 'admin_session';
    private const DUMMY_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';

    public function __construct(private readonly PDO $db, private readonly RateLimiter $rateLimiter)
    {
    }

    /**
     * @return array{token: string, csrf_token: string, expires_at: string, username: string}
     */
    public function login(string $username, string $password, string $ip, string $userAgent): array
    {
        $username = trim($username);
        $usernameKey = strtolower($username);
        $ipMax = env_int('LOGIN_RATE_LIMIT_IP_MAX', 20, 1, 10000);
        $userMax = env_int('LOGIN_RATE_LIMIT_USER_MAX', 5, 1, 1000);
        $window = env_int('LOGIN_RATE_LIMIT_WINDOW_SECONDS', 900, 60, 86400);

        $this->rateLimiter->assertAllowed('admin_login_ip', $ip, $ipMax, $window);
        $this->rateLimiter->assertAllowed('admin_login_user', $usernameKey, $userMax, $window);

        $stmt = $this->db->prepare('SELECT id, username, password FROM admin_users WHERE username = :username LIMIT 1');
        $stmt->execute([':username' => $username]);
        $admin = $stmt->fetch();

        $hash = is_array($admin) ? (string) $admin['password'] : self::DUMMY_HASH;
        $passwordValid = password_verify($password, $hash);

        if (!is_array($admin) || !$passwordValid) {
            // Dummy verification above keeps the failure path closer in time
            // for unknown and known usernames.
            $this->rateLimiter->recordFailure('admin_login_ip', $ip, $window);
            $this->rateLimiter->recordFailure('admin_login_user', $usernameKey, $window);
            throw new ApiException(401, 'Invalid username or password');
        }

        $this->rateLimiter->clear('admin_login_user', $usernameKey);

        if (password_needs_rehash($hash, PASSWORD_DEFAULT)) {
            $rehash = $this->db->prepare('UPDATE admin_users SET password = :password WHERE id = :id');
            $rehash->execute([
                ':password' => password_hash($password, PASSWORD_DEFAULT),
                ':id' => (int) $admin['id'],
            ]);
        }

        $token = bin2hex(random_bytes(32));
        $csrfToken = bin2hex(random_bytes(32));
        $now = Clock::now();
        $ttl = env_int('SESSION_TTL_SECONDS', 28800, 300, 604800);
        $expiresAt = $now->modify("+{$ttl} seconds");

        // Opportunistically remove long-expired session rows without touching
        // recent audit-relevant revocations.
        $purge = $this->db->prepare('DELETE FROM admin_sessions WHERE expires_at < :cutoff');
        $purge->execute([':cutoff' => $now->modify('-7 days')->format('Y-m-d H:i:s')]);

        $insert = $this->db->prepare(
            'INSERT INTO admin_sessions
                (admin_id, token_hash, csrf_token, created_at, last_seen_at, expires_at, revoked_at, ip_address, user_agent)
             VALUES
                (:admin_id, :token_hash, :csrf_token, :created_at, :last_seen_at, :expires_at, NULL, :ip_address, :user_agent)'
        );
        $insert->execute([
            ':admin_id' => (int) $admin['id'],
            ':token_hash' => hash('sha256', $token),
            ':csrf_token' => $csrfToken,
            ':created_at' => $now->format('Y-m-d H:i:s'),
            ':last_seen_at' => $now->format('Y-m-d H:i:s'),
            ':expires_at' => $expiresAt->format('Y-m-d H:i:s'),
            ':ip_address' => mb_substr($ip, 0, 45),
            ':user_agent' => mb_substr($userAgent, 0, 255),
        ]);

        return [
            'token' => $token,
            'csrf_token' => $csrfToken,
            'expires_at' => $expiresAt->format('Y-m-d H:i:s'),
            'username' => (string) $admin['username'],
        ];
    }

    /**
     * Resolve a raw cookie token to an active session, enforcing absolute and
     * idle expiry. Returns null for unknown, expired or revoked sessions.
     *
     * @return array{session_id: int, admin_id: int, username: string, csrf_token: string, expires_at: string}|null
     */
    public function authenticate(string $token): ?array
    {
        if (!preg_match('/^[a-f0-9]{64}$/', $token)) {
            return null;
        }

        $stmt = $this->db->prepare(
            'SELECT s.id AS session_id, s.admin_id, s.csrf_token, s.expires_at, s.last_seen_at, s.revoked_at, a.username
             FROM admin_sessions s
             INNER JOIN admin_users a ON a.id = s.admin_id
             WHERE s.token_hash = :token_hash
             LIMIT 1'
        );
        $stmt->execute([':token_hash' => hash('sha256', $token)]);
        $session = $stmt->fetch();

        if (!is_array($session) || $session['revoked_at'] !== null) {
            return null;
        }

        $now = Clock::now();
        $expiresAt = new DateTimeImmutable((string) $session['expires_at'], app_timezone());
        $lastSeen = new DateTimeImmutable((string) $session['last_seen_at'], app_timezone());
        $idleSeconds = env_int('SESSION_IDLE_TIMEOUT_SECONDS', 1800, 60, 604800);

        if ($expiresAt <= $now || $lastSeen->modify("+{$idleSeconds} seconds") <= $now) {
            $revoke = $this->db->prepare('UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, :now) WHERE id = :id');
            $revoke->execute([
                ':now' => $now->format('Y-m-d H:i:s'),
                ':id' => (int) $session['session_id'],
            ]);

            return null;
        }

        $touch = $this->db->prepare('UPDATE admin_sessions SET last_seen_at = :now WHERE id = :id');
        $touch->execute([
            ':now' => $now->format('Y-m-d H:i:s'),
            ':id' => (int) $session['session_id'],
        ]);

        return [
            'session_id' => (int) $session['session_id'],
            'admin_id' => (int) $session['admin_id'],
            'username' => (string) $session['username'],
            'csrf_token' => (string) $session['csrf_token'],
            'expires_at' => (string) $session['expires_at'],
        ];
    }

    public function revoke(int $sessionId, int $adminId): void
    {
        $stmt = $this->db->prepare(
            'UPDATE admin_sessions SET revoked_at = :now WHERE id = :id AND admin_id = :admin_id AND revoked_at IS NULL'
        );
        $stmt->execute([
            ':now' => Clock::now()->format('Y-m-d H:i:s'),
            ':id' => $sessionId,
            ':admin_id' => $adminId,
        ]);
    }
}
