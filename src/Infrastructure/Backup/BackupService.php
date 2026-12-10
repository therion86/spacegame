<?php

declare(strict_types=1);

namespace Aeternis\Infrastructure\Backup;

use Aeternis\Infrastructure\Database\Database;
use PDO;

/**
 * Konsistente SQLite-Sicherungen über VACUUM INTO (SQLite ≥ 3.27).
 * VACUUM INTO liest innerhalb einer Lesetransaktion einen konsistenten Schnappschuss,
 * auch während WAL-Schreibvorgänge anderer Prozesse laufen. Die Datenbankdatei wird
 * nie direkt kopiert.
 */
final class BackupService
{
    public function __construct(
        private readonly Database $db,
        private readonly string $backupDir,
    ) {
    }

    /** @return array{path:string, bytes:int, integrity:string} */
    public function create(string $label = 'auto'): array
    {
        if (!is_dir($this->backupDir)) {
            mkdir($this->backupDir, 0770, true);
        }
        $label = preg_replace('/[^a-z0-9_-]/i', '', $label) ?: 'auto';
        $file = sprintf('%s/aeternis-%s-%s.sqlite', rtrim($this->backupDir, '/\\'), gmdate('Ymd-His'), $label);
        if (is_file($file)) {
            $file = substr($file, 0, -7) . '-' . bin2hex(random_bytes(2)) . '.sqlite';
        }
        $this->db->pdo()->exec('VACUUM INTO ' . $this->db->pdo()->quote($file));
        $integrity = self::verify($file);
        if ($integrity !== 'ok') {
            @unlink($file);
            throw new \RuntimeException('Sicherung fehlerhaft: ' . $integrity);
        }
        return ['path' => $file, 'bytes' => (int) filesize($file), 'integrity' => $integrity];
    }

    /** Öffnet eine Sicherung schreibgeschützt und prüft Integrität und Schema. */
    public static function verify(string $file): string
    {
        if (!is_file($file)) {
            return 'Datei fehlt';
        }
        try {
            $pdo = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
            $result = (string) $pdo->query('PRAGMA integrity_check')->fetchColumn();
            if ($result !== 'ok') {
                return $result;
            }
            $hasSchema = $pdo->query("SELECT COUNT(*) FROM sqlite_master WHERE name IN ('schema_migrations','worlds','colonies')")->fetchColumn();
            return (int) $hasSchema === 3 ? 'ok' : 'Schema unvollständig';
        } catch (\Throwable $e) {
            return 'Fehler: ' . $e->getMessage();
        }
    }

    /**
     * Rotierende Aufbewahrung: behält die neuesten $keep Sicherungen.
     * @return list<string> gelöschte Dateien
     */
    public function rotate(int $keep): array
    {
        $files = glob(rtrim($this->backupDir, '/\\') . '/aeternis-*.sqlite') ?: [];
        rsort($files); // Zeitstempel im Namen → lexikografisch = chronologisch
        $deleted = [];
        foreach (array_slice($files, max(1, $keep)) as $f) {
            if (@unlink($f)) {
                $deleted[] = $f;
            }
        }
        return $deleted;
    }

    /** @return list<array{file:string, bytes:int, modified:string}> */
    public function list(): array
    {
        $files = glob(rtrim($this->backupDir, '/\\') . '/aeternis-*.sqlite') ?: [];
        rsort($files);
        return array_map(static fn (string $f) => ['file' => basename($f), 'bytes' => (int) filesize($f), 'modified' => gmdate('c', (int) filemtime($f))], $files);
    }

    /**
     * Stellt eine Sicherung wieder her. Der Worker und PHP-FPM müssen gestoppt sein.
     * Die aktuelle Datenbank wird vorher selbst gesichert (pre-restore).
     */
    public static function restore(string $backupFile, string $targetDb): void
    {
        $check = self::verify($backupFile);
        if ($check !== 'ok') {
            throw new \RuntimeException('Sicherung ist nicht gültig: ' . $check);
        }
        $tmp = $targetDb . '.restore-' . bin2hex(random_bytes(3));
        if (!copy($backupFile, $tmp)) {
            throw new \RuntimeException('Kopieren fehlgeschlagen');
        }
        if (self::verify($tmp) !== 'ok') {
            @unlink($tmp);
            throw new \RuntimeException('Kopie ist beschädigt');
        }
        foreach (['-wal', '-shm'] as $suffix) {
            if (is_file($targetDb . $suffix)) {
                @unlink($targetDb . $suffix);
            }
        }
        if (is_file($targetDb) && !@unlink($targetDb)) {
            @unlink($tmp);
            throw new \RuntimeException('Zieldatenbank ist gesperrt – Dienste zuerst stoppen.');
        }
        if (!rename($tmp, $targetDb)) {
            throw new \RuntimeException('Umbenennen fehlgeschlagen');
        }
    }
}
