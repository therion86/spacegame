<?php

declare(strict_types=1);

/*
 * Konsistente SQLite-Sicherung mit Rotation und Wiederherstellungsprüfung.
 *   php bin/backup.php                 Sicherung erstellen + rotieren
 *   php bin/backup.php --list          vorhandene Sicherungen anzeigen
 *   php bin/backup.php --loop <sek>    Dauerbetrieb (Backup-Container)
 *   php bin/backup.php --export <id>   Spielstand-Export als JSON nach storage/exports
 */
require __DIR__ . '/bootstrap.php';

use Aeternis\Infrastructure\Backup\BackupService;

$app = aeternis_app();
$dir = (string) ($app->env['BACKUP_DIR'] ?? $app->root . '/storage/backups');
$keep = (int) ($app->env['BACKUP_KEEP'] ?? 14);
$svc = new BackupService($app->db, $dir);

if (in_array('--list', $argv, true)) {
    foreach ($svc->list() as $b) {
        aeternis_log(sprintf('%s  %8.1f KiB  %s', $b['file'], $b['bytes'] / 1024, $b['modified']));
    }
    exit(0);
}

$exportIdx = array_search('--export', $argv, true);
if ($exportIdx !== false) {
    $worldId = (int) ($argv[$exportIdx + 1] ?? 0);
    $exportDir = (string) ($app->env['EXPORT_DIR'] ?? $app->root . '/storage/exports');
    if (!is_dir($exportDir)) {
        mkdir($exportDir, 0770, true);
    }
    $file = sprintf('%s/world-%d-%s.json', $exportDir, $worldId, gmdate('Ymd-His'));
    file_put_contents($file, json_encode($app->saves->export($worldId), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
    aeternis_log("Export geschrieben: $file");
    exit(0);
}

$loopIdx = array_search('--loop', $argv, true);
$interval = $loopIdx !== false ? max(300, (int) ($argv[$loopIdx + 1] ?? 21600)) : 0;

do {
    try {
        $r = $svc->create($interval > 0 ? 'scheduled' : 'manual');
        aeternis_log(sprintf('Sicherung erstellt: %s (%.1f KiB, Integrität: %s)', $r['path'], $r['bytes'] / 1024, $r['integrity']));
        foreach ($svc->rotate($keep) as $d) {
            aeternis_log('Rotiert (gelöscht): ' . basename($d));
        }
    } catch (Throwable $e) {
        fwrite(STDERR, 'Sicherung fehlgeschlagen: ' . $e->getMessage() . "\n");
        if ($interval === 0) {
            exit(1);
        }
    }
    if ($interval > 0) {
        sleep($interval);
    }
} while ($interval > 0);
exit(0);
