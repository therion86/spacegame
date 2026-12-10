<?php

declare(strict_types=1);

namespace Aeternis\Security;

/**
 * Sitzungsabstraktion (nativ für HTTP, speicherbasiert für Tests).
 */
interface Session
{
    public function get(string $key, mixed $default = null): mixed;

    public function set(string $key, mixed $value): void;

    public function regenerate(): void;

    public function destroy(): void;
}
