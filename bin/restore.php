<?php

declare(strict_types=1);

/*
 * Wiederherstellung einer SQLite-Sicherung.
 *   php bin/restore.php <datei|name> [--force]
 *
 * Vorher Worker und PHP-FPM stoppen (docker compose stop app worker).
 * Die aktuelle Datenbank wird automatisch als "pre-restore" gesichert.
 */
require __DIR__ . '/bootstrap.php';

use Aeternis\Application\App;
use Aeternis\Infrastructure\Backup\BackupService;
use Aeternis\Infrastructure\Database\Database;

$env = App::envFromSystem();
$root = dirname(__DIR__);
$dbPath = (string) ($env['DB_PATH'] ?? $root . '/storage/database/aeternis.sqlite');
$dir = (string) ($env['BACKUP_DIR'] ?? $root . '/storage/backups');
$arg = $argv[1] ?? '';
if ($arg === '' || str_starts_with($arg, '--')) {
    fwrite(STDERR, "Verwendung: php bin/restore.php <sicherungsdatei> [--force]\n");
    exit(1);
}
$file = is_file($arg) ? $arg : rtrim($dir, '/\\') . '/' . basename($arg);
$force = in_array('--force', $argv, true);

if (is_file($dbPath)) {
    $db = new Database($dbPath);
    $lease = $db->fetchOne("SELECT * FROM worker_leases WHERE name = 'world-simulation'");
    if ($lease !== null && (int) $lease['expires_at'] > (int) (microtime(true) * 1000) && !$force) {
        fwrite(STDERR, "Ein Worker hält aktuell die Simulations-Lease. Dienste stoppen oder --force verwenden.\n");
        exit(2);
    }
    $pre = (new BackupService($db, $dir))->create('pre-restore');
    aeternis_log('Aktueller Stand gesichert: ' . $pre['path']);
    $db->pdo()->exec('PRAGMA wal_checkpoint(TRUNCATE)');
    unset($db);
    gc_collect_cycles();
}

try {
    BackupService::restore($file, $dbPath);
    aeternis_log('Wiederhergestellt aus: ' . $file);
    $check = BackupService::verify($dbPath);
    aeternis_log('Prüfung der wiederhergestellten Datenbank: ' . $check);
    aeternis_log('Bitte anschließend bin/migrate.php ausführen und die Dienste starten.');
    exit($check === 'ok' ? 0 : 1);
} catch (Throwable $e) {
    fwrite(STDERR, 'Wiederherstellung fehlgeschlagen: ' . $e->getMessage() . "\n");
    exit(1);
}
