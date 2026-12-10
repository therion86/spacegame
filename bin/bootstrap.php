<?php

declare(strict_types=1);

use Aeternis\Application\App;

require dirname(__DIR__) . '/vendor/autoload.php';

/** Lädt optional eine .env-Datei (nur für lokale CLI-Nutzung ohne Docker). */
(static function (): void {
    $file = dirname(__DIR__) . '/.env';
    if (!is_file($file)) {
        return;
    }
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        if (str_starts_with(trim($line), '#') || !str_contains($line, '=')) {
            continue;
        }
        [$k, $v] = array_map('trim', explode('=', $line, 2));
        if (getenv($k) === false) {
            putenv("$k=$v");
        }
    }
})();

function aeternis_app(): App
{
    return new App(App::envFromSystem());
}

function aeternis_log(string $msg): void
{
    fwrite(STDOUT, sprintf("[%s] %s\n", gmdate('Y-m-d H:i:s'), $msg));
}
