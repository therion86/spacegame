<?php

declare(strict_types=1);

namespace Aeternis\Infrastructure\Database;

use PDO;
use PDOException;
use PDOStatement;
use Throwable;

/**
 * Dünne PDO-SQLite-Hülle.
 *
 * - Foreign Keys, WAL, Busy-Timeout werden beim Verbindungsaufbau gesetzt.
 * - Schreibtransaktionen laufen als BEGIN IMMEDIATE, damit Sperrkonflikte
 *   sofort beim Start (und nicht erst beim ersten Schreiben) auftreten und
 *   kontrolliert wiederholt werden können.
 * - Vorübergehende Sperren (SQLITE_BUSY/LOCKED) werden begrenzt wiederholt.
 */
final class Database
{
    private PDO $pdo;
    private int $txDepth = 0;

    public function __construct(
        private readonly string $path,
        private readonly int $busyTimeoutMs = 5000,
        private readonly int $maxRetries = 5,
    ) {
        $dsn = $path === ':memory:' ? 'sqlite::memory:' : 'sqlite:' . $path;
        if ($path !== ':memory:') {
            $dir = dirname($path);
            if (!is_dir($dir)) {
                mkdir($dir, 0770, true);
            }
        }
        $this->pdo = new PDO($dsn, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_STRINGIFY_FETCHES => false,
            PDO::ATTR_TIMEOUT => (int) ceil($busyTimeoutMs / 1000),
        ]);
        $this->pdo->exec('PRAGMA foreign_keys = ON');
        $this->pdo->exec('PRAGMA busy_timeout = ' . $busyTimeoutMs);
        if ($path !== ':memory:') {
            $this->pdo->exec('PRAGMA journal_mode = WAL');
            $this->pdo->exec('PRAGMA synchronous = NORMAL');
        }
        $this->pdo->exec('PRAGMA temp_store = MEMORY');
    }

    public function path(): string
    {
        return $this->path;
    }

    public function pdo(): PDO
    {
        return $this->pdo;
    }

    /** @param array<string|int, mixed> $params */
    public function query(string $sql, array $params = []): PDOStatement
    {
        $stmt = $this->pdo->prepare($sql);
        foreach ($params as $key => $value) {
            $name = is_int($key) ? $key + 1 : (str_starts_with($key, ':') ? $key : ':' . $key);
            $type = match (true) {
                is_int($value) => PDO::PARAM_INT,
                is_bool($value) => PDO::PARAM_INT,
                $value === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            $stmt->bindValue($name, is_bool($value) ? (int) $value : $value, $type);
        }
        $stmt->execute();
        return $stmt;
    }

    /**
     * @param array<string|int, mixed> $params
     * @return array<string, mixed>|null
     */
    public function fetchOne(string $sql, array $params = []): ?array
    {
        $row = $this->query($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    /**
     * @param array<string|int, mixed> $params
     * @return list<array<string, mixed>>
     */
    public function fetchAll(string $sql, array $params = []): array
    {
        return $this->query($sql, $params)->fetchAll();
    }

    /** @param array<string|int, mixed> $params */
    public function fetchValue(string $sql, array $params = []): mixed
    {
        $v = $this->query($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    /** @param array<string|int, mixed> $params */
    public function execute(string $sql, array $params = []): int
    {
        return $this->query($sql, $params)->rowCount();
    }

    /** @param array<string, mixed> $row */
    public function insert(string $table, array $row): int
    {
        self::assertIdentifier($table);
        $cols = array_keys($row);
        foreach ($cols as $c) {
            self::assertIdentifier($c);
        }
        $sql = sprintf(
            'INSERT INTO %s (%s) VALUES (%s)',
            $table,
            implode(', ', $cols),
            implode(', ', array_map(static fn (string $c) => ':' . $c, $cols)),
        );
        $this->query($sql, $row);
        return (int) $this->pdo->lastInsertId();
    }

    public function lastInsertId(): int
    {
        return (int) $this->pdo->lastInsertId();
    }

    public function inTransaction(): bool
    {
        return $this->txDepth > 0;
    }

    /**
     * Führt $fn in einer kurzen IMMEDIATE-Schreibtransaktion aus.
     * Verschachtelte Aufrufe laufen in der äußeren Transaktion mit.
     * Bei vorübergehenden Sperren wird die gesamte Transaktion begrenzt wiederholt.
     *
     * @template T
     * @param callable(Database): T $fn
     * @return T
     */
    public function transaction(callable $fn): mixed
    {
        if ($this->txDepth > 0) {
            return $fn($this);
        }
        $attempt = 0;
        while (true) {
            try {
                $this->pdo->exec('BEGIN IMMEDIATE');
                $this->txDepth = 1;
                try {
                    $result = $fn($this);
                    $this->pdo->exec('COMMIT');
                    $this->txDepth = 0;
                    return $result;
                } catch (Throwable $e) {
                    $this->txDepth = 0;
                    // PDO kennt per exec() gestartete Transaktionen nicht → immer explizit zurückrollen.
                    try {
                        $this->pdo->exec('ROLLBACK');
                    } catch (PDOException) {
                        // keine aktive Transaktion (z. B. COMMIT selbst schlug fehl und rollte zurück)
                    }
                    throw $e;
                }
            } catch (PDOException $e) {
                $this->txDepth = 0;
                if (self::isTransientLock($e) && $attempt < $this->maxRetries) {
                    $attempt++;
                    usleep((int) (25_000 * (2 ** $attempt) + random_int(0, 20_000)));
                    continue;
                }
                throw $e;
            }
        }
    }

    public static function isTransientLock(PDOException $e): bool
    {
        $msg = $e->getMessage();
        return str_contains($msg, 'database is locked')
            || str_contains($msg, 'database table is locked')
            || str_contains($msg, 'SQLITE_BUSY');
    }

    private static function assertIdentifier(string $id): void
    {
        if (!preg_match('/^[a-z_][a-z0-9_]*$/', $id)) {
            throw new \InvalidArgumentException('Ungültiger SQL-Bezeichner: ' . $id);
        }
    }
}
