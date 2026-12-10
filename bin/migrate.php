<?php

declare(strict_types=1);

/*
 * Datenbankinitialisierung, Migrationen, Installation statischer Spieldefinitionen, Versionsprüfung.
 *   php bin/migrate.php            Migrationen ausführen + Definitionen installieren
 *   php bin/migrate.php --status   Nur Status anzeigen
 */
require __DIR__ . '/bootstrap.php';

$app = aeternis_app();
$migrator = $app->migrator();

if (in_array('--status', $argv, true)) {
    aeternis_log('Datenbank: ' . $app->db->path());
    aeternis_log('Schema-Version: ' . ($migrator->currentVersion() ?? 'leer'));
    $pending = array_keys($migrator->pending());
    aeternis_log('Ausstehend: ' . ($pending === [] ? 'keine' : implode(', ', $pending)));
    exit($pending === [] ? 0 : 2);
}

try {
    $ran = $migrator->migrate();
    aeternis_log($ran === [] ? 'Schema ist aktuell (' . $migrator->currentVersion() . ').' : 'Migrationen ausgeführt: ' . implode(', ', $ran));
    $n = $app->installDefinitions();
    aeternis_log("Spieldefinitionen installiert: $n Einträge.");
    $check = $app->db->fetchValue('PRAGMA integrity_check');
    aeternis_log('Integritätsprüfung: ' . $check);
    exit($check === 'ok' ? 0 : 1);
} catch (Throwable $e) {
    fwrite(STDERR, 'Migration fehlgeschlagen: ' . $e->getMessage() . "\n");
    exit(1);
}
