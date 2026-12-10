<?php

declare(strict_types=1);

namespace Aeternis\Infrastructure\Database;

/**
 * Führt versionierte SQL-Migrationen aus database/migrations aus.
 * Dateiname: NNNN_beschreibung.sql. Jede Migration läuft in einer Transaktion.
 * Wird nur über bin/migrate.php bzw. den migration-Service aufgerufen,
 * niemals bei einer Webanfrage.
 */
final class Migrator
{
    public function __construct(
        private readonly Database $db,
        private readonly string $migrationsDir,
    ) {
    }

    /** @return list<string> ausgeführte Migrationen */
    public function migrate(): array
    {
        $this->db->pdo()->exec(
            'CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL,
                checksum TEXT NOT NULL
            )'
        );
        $applied = [];
        foreach ($this->db->fetchAll('SELECT version, checksum FROM schema_migrations') as $row) {
            $applied[$row['version']] = $row['checksum'];
        }

        $ran = [];
        foreach ($this->files() as $version => $file) {
            $sql = (string) file_get_contents($file);
            $checksum = hash('sha256', $sql);
            if (isset($applied[$version])) {
                if ($applied[$version] !== $checksum) {
                    throw new \RuntimeException(
                        "Migration $version wurde nach der Ausführung verändert (Checksumme weicht ab)."
                    );
                }
                continue;
            }
            $this->db->transaction(function (Database $db) use ($sql, $version, $checksum): void {
                $db->pdo()->exec($sql);
                $db->insert('schema_migrations', [
                    'version' => $version,
                    'applied_at' => gmdate('Y-m-d\TH:i:s\Z'),
                    'checksum' => $checksum,
                ]);
            });
            $ran[] = $version;
        }
        return $ran;
    }

    /** @return array<string, string> */
    public function pending(): array
    {
        $exists = $this->db->fetchValue(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
        );
        $applied = $exists ? array_column($this->db->fetchAll('SELECT version FROM schema_migrations'), 'version') : [];
        return array_diff_key($this->files(), array_flip($applied));
    }

    public function currentVersion(): ?string
    {
        $exists = $this->db->fetchValue(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
        );
        if (!$exists) {
            return null;
        }
        $v = $this->db->fetchValue('SELECT MAX(version) FROM schema_migrations');
        return $v === null ? null : (string) $v;
    }

    /** @return array<string, string> version => path */
    private function files(): array
    {
        $out = [];
        foreach (glob(rtrim($this->migrationsDir, '/\\') . '/*.sql') ?: [] as $file) {
            $base = basename($file, '.sql');
            if (preg_match('/^(\d{4})_/', $base, $m)) {
                $out[$m[1]] = $file;
            }
        }
        ksort($out);
        return $out;
    }
}
