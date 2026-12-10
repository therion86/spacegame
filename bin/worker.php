<?php

declare(strict_types=1);

/*
 * Game-Worker: persistente Spielsimulation.
 *   php bin/worker.php            Dauerbetrieb
 *   php bin/worker.php --once     Ein Durchlauf (z. B. für Cron oder Tests)
 *
 * - Lease-System verhindert parallele Simulation (worker_leases).
 * - SIGTERM/SIGINT beenden den Worker kontrolliert nach dem aktuellen Ereignis.
 * - Nach einem Neustart werden alle seitdem fälligen Ereignisse in zeitlicher
 *   Reihenfolge in begrenzten Paketen nachverarbeitet (Offline-Zeit).
 */
require __DIR__ . '/bootstrap.php';

$app = aeternis_app();
$once = in_array('--once', $argv, true);
$sim = (array) $app->content->balance('simulation');
$tickMs = (int) $sim['worker_tick_ms'];
$ttl = (int) $sim['lease_ttl_ms'];
$batch = (int) $sim['event_batch_size'];
$holder = gethostname() . ':' . getmypid() . ':' . bin2hex(random_bytes(3));
$stop = false;

if (function_exists('pcntl_async_signals')) {
    pcntl_async_signals(true);
    $handler = static function () use (&$stop): void {
        $stop = true;
    };
    pcntl_signal(SIGTERM, $handler);
    pcntl_signal(SIGINT, $handler);
}

$pending = $app->migrator()->pending();
if ($pending !== []) {
    fwrite(STDERR, 'Ausstehende Migrationen: ' . implode(', ', array_keys($pending)) . ". Bitte zuerst bin/migrate.php ausführen.\n");
    exit(3);
}

aeternis_log("Worker $holder gestartet (Tick {$tickMs} ms).");
$hadLease = false;
$lastHeartbeatLog = 0;

do {
    $start = microtime(true);
    try {
        if ($app->lease->acquire('world-simulation', $holder, $ttl)) {
            if (!$hadLease) {
                aeternis_log('Simulations-Lease erhalten.');
                $hadLease = true;
            }
            // Pakete abarbeiten, solange Ereignisse fällig sind (mit Lease-Erneuerung)
            do {
                $r = $app->processor->processDue(null, $batch);
                if ($r['processed'] > 0 || $r['failed'] > 0) {
                    aeternis_log(sprintf('Ereignisse: %d verarbeitet, %d fehlgeschlagen, %d ausstehend.', $r['processed'], $r['failed'], $r['remaining']));
                }
                if ($r['remaining'] > 0) {
                    $app->lease->acquire('world-simulation', $holder, $ttl);
                }
            } while ($r['remaining'] > 0 && $r['processed'] > 0 && !$stop);
        } elseif ($hadLease || time() - $lastHeartbeatLog > 60) {
            aeternis_log('Lease wird von einem anderen Worker gehalten – warte.');
            $hadLease = false;
            $lastHeartbeatLog = time();
        }
    } catch (Throwable $e) {
        fwrite(STDERR, '[worker] ' . get_class($e) . ': ' . $e->getMessage() . "\n");
    }
    if ($once) {
        break;
    }
    $elapsed = (int) ((microtime(true) - $start) * 1000);
    $sleep = max(50, $tickMs - $elapsed);
    for ($slept = 0; $slept < $sleep && !$stop; $slept += 100) {
        usleep(min(100, $sleep - $slept) * 1000);
    }
} while (!$stop);

$app->lease->release('world-simulation', $holder);
aeternis_log('Worker kontrolliert beendet.');
exit(0);
