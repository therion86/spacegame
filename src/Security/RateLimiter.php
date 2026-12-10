<?php

declare(strict_types=1);

namespace Aeternis\Security;

/**
 * Sitzungsbasiertes Token-Bucket-Limit (keine Datenbank-Schreibzugriffe).
 * Für Mehrspielerbetrieb später durch ein IP-/kontobasiertes Limit ergänzen.
 */
final class RateLimiter
{
    public function __construct(
        private readonly Session $session,
        private readonly float $capacity,
        private readonly float $refillPerSecond,
    ) {
    }

    public function allow(string $bucket, float $cost = 1.0): bool
    {
        $now = microtime(true);
        $key = 'rl_' . $bucket;
        $state = $this->session->get($key, ['tokens' => $this->capacity, 'at' => $now]);
        $tokens = min($this->capacity, (float) $state['tokens'] + ($now - (float) $state['at']) * $this->refillPerSecond);
        $ok = $tokens >= $cost;
        if ($ok) {
            $tokens -= $cost;
        }
        $this->session->set($key, ['tokens' => $tokens, 'at' => $now]);
        return $ok;
    }
}
