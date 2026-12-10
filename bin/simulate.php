<?php

declare(strict_types=1);

/*
 * Entwicklungswerkzeug für überprüfbare Echtzeit-/Offline-Simulation.
 *   php bin/simulate.php status <world_id>
 *   php bin/simulate.php advance <world_id> <stunden>   (nur Welten mit dev_mode = 1)
 *   php bin/simulate.php process [world_id]             fällige Ereignisse verarbeiten
 */
require __DIR__ . '/bootstrap.php';

$app = aeternis_app();
$cmd = $argv[1] ?? 'help';
$worldId = isset($argv[2]) ? (int) $argv[2] : null;

$status = static function (int $worldId) use ($app): void {
    $world = $app->db->fetchOne('SELECT * FROM worlds WHERE id = ?', [$worldId]);
    if ($world === null) {
        fwrite(STDERR, "Welt $worldId nicht gefunden.\n");
        exit(1);
    }
    $now = $app->clock->worldNowMs($world);
    aeternis_log(sprintf('Welt %d „%s“ – Weltzeit %s UTC (Offset %.2f h), Geschwindigkeit %dx',
        $worldId, $world['name'], gmdate('Y-m-d H:i:s', intdiv($now, 1000)), $world['time_offset_ms'] / 3_600_000, $world['speed']));
    aeternis_log('Ausstehende Ereignisse: ' . $app->events->pendingCount($worldId) . ' (fällig: ' . $app->events->pendingCount($worldId, $now) . ')');
    foreach ($app->db->fetchAll('SELECT id FROM colonies WHERE world_id = ?', [$worldId]) as $c) {
        $v = $app->colonies->view((int) $c['id'], $now);
        aeternis_log(sprintf('  Kolonie %d %s (%s)%s', $v['id'], $v['name'], $v['coord'], $v['is_homeworld'] ? ' [Heimatplanet]' : ''));
        foreach ($v['resources'] as $res => $r) {
            aeternis_log(sprintf('    %-16s %14.1f  %+10.1f/h  Lager %s', $res, $r['amount'], $r['rate_per_hour'], $r['cap'] === null ? '∞' : number_format($r['cap'], 0, ',', '.')));
        }
        aeternis_log(sprintf('    Energie %d / %d (%.0f %%)', $v['energy']['produced'], $v['energy']['demand'], $v['energy']['efficiency'] * 100));
    }
};

switch ($cmd) {
    case 'status':
        if ($worldId === null) {
            foreach ($app->db->fetchAll('SELECT id, name, status, speed, dev_mode FROM worlds ORDER BY id') as $w) {
                aeternis_log(sprintf('Welt %d „%s“ – %s, %dx%s', $w['id'], $w['name'], $w['status'], $w['speed'], $w['dev_mode'] ? ', Entwicklungsmodus' : ''));
            }
            break;
        }
        $status($worldId);
        break;
    case 'advance':
        $hours = (float) ($argv[3] ?? 0);
        $app->worlds->advanceTime((int) $worldId, (int) round($hours * 3_600_000));
        aeternis_log("Weltzeit um $hours h vorgespult. Verarbeite Ereignisse …");
        do {
            $r = $app->processor->processDue($worldId, 500);
            aeternis_log(sprintf('  %d verarbeitet, %d fehlgeschlagen, %d ausstehend', $r['processed'], $r['failed'], $r['remaining']));
        } while ($r['remaining'] > 0 && $r['processed'] > 0);
        $status((int) $worldId);
        break;
    case 'process':
        $r = $app->processor->processDue($worldId, 1000);
        aeternis_log(sprintf('%d verarbeitet, %d fehlgeschlagen, %d ausstehend', $r['processed'], $r['failed'], $r['remaining']));
        break;
    default:
        echo "Verwendung:\n  php bin/simulate.php status <world_id>\n  php bin/simulate.php advance <world_id> <stunden>\n  php bin/simulate.php process [world_id]\n";
}
unset($status, $cmd);
exit(0);
