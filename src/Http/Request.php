<?php

declare(strict_types=1);

namespace Aeternis\Http;

use Aeternis\Domain\GameException;

final class Request
{
    /** @var array<string, string> */
    public array $params = [];

    /**
     * @param array<string, mixed> $query
     * @param array<string, string> $headers Kleinbuchstaben-Schlüssel
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly array $query = [],
        public readonly array $headers = [],
        public readonly string $rawBody = '',
        public readonly string $clientIp = '0.0.0.0',
    ) {
    }

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach ($_SERVER as $k => $v) {
            if (str_starts_with($k, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($k, 5)))] = (string) $v;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = (string) $_SERVER['CONTENT_TYPE'];
        }
        $path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';
        $body = (string) file_get_contents('php://input', false, null, 0, 8 * 1024 * 1024);
        return new self(
            strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')),
            rawurldecode($path),
            $_GET,
            $headers,
            $body,
            (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'),
        );
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }

    /** @return array<string, mixed> */
    public function json(): array
    {
        if ($this->rawBody === '') {
            return [];
        }
        $ct = $this->header('content-type') ?? '';
        if (!str_contains($ct, 'application/json')) {
            throw new GameException('UNSUPPORTED_MEDIA_TYPE', 'Content-Type application/json erwartet.', 415);
        }
        try {
            $data = json_decode($this->rawBody, true, 64, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new GameException('INVALID_JSON', 'Ungültiges JSON.', 400);
        }
        if (!is_array($data)) {
            throw new GameException('INVALID_JSON', 'JSON-Objekt erwartet.', 400);
        }
        return $data;
    }

    public function intParam(string $name): int
    {
        $v = $this->params[$name] ?? '';
        if (!ctype_digit($v) || strlen($v) > 12) {
            throw new GameException('VALIDATION', "Ungültiger Parameter $name.", 400);
        }
        return (int) $v;
    }

    public function isMutating(): bool
    {
        return !in_array($this->method, ['GET', 'HEAD', 'OPTIONS'], true);
    }
}
