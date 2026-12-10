<?php

declare(strict_types=1);

/*
 * Healthcheck für Container.
 *   php bin/healthcheck.php            Datenbank erreichbar, Schema aktuell (app)
 *   php bin/healthcheck.php --worker   zusätzlich: dieser Worker lebt (Lease-Herzschlag oder Warteposition)
 */
require __DIR__ . '/bootstrap.php';

try {
    $app = aeternis_app();
    if ($app->migrator()->pending() !== []) {
        fwrite(STDERR, "Migrationen ausstehend\n");
        exit(1);
    }
    $app->db->fetchValue('SELECT COUNT(*) FROM worlds');
    if (in_array('--worker', $argv, true)) {
        $lease = $app->lease->status('world-simulation');
        $now = $app->clock->realNowMs();
        if ($lease === null || (int) $lease['heartbeat_at'] < $now - 60_000) {
            fwrite(STDERR, "Kein aktiver Simulations-Worker\n");
            exit(1);
        }
    }
    echo "ok\n";
    exit(0);
} catch (Throwable $e) {
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
