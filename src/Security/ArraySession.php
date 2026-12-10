<?php

declare(strict_types=1);

namespace Aeternis\Security;

/** Speicherbasierte Sitzung für Tests und CLI. */
final class ArraySession implements Session
{
    /** @var array<string, mixed> */
    private array $data = [];

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->data[$key] ?? $default;
    }

    public function set(string $key, mixed $value): void
    {
        $this->data[$key] = $value;
    }

    public function regenerate(): void
    {
    }

    public function destroy(): void
    {
        $this->data = [];
    }
}
