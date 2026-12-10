<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Infrastructure\Database\Database;

final class Notifier
{
    public function __construct(private readonly Database $db)
    {
    }

    /** @param array<string, mixed> $data */
    public function notify(int $worldId, int $empireId, string $category, string $title, string $body, int $gameTimeMs, array $data = []): void
    {
        $this->db->insert('notifications', [
            'world_id' => $worldId,
            'empire_id' => $empireId,
            'category' => $category,
            'title' => $title,
            'body' => $body,
            'data_json' => json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'game_time_ms' => $gameTimeMs,
        ]);
    }
}
