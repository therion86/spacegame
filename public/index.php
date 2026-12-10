<?php

declare(strict_types=1);

use Aeternis\Application\App;
use Aeternis\Http\Kernel;
use Aeternis\Http\Request;
use Aeternis\Security\NativeSession;

require dirname(__DIR__) . '/vendor/autoload.php';

$path = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/';

// Eingebauter PHP-Entwicklungsserver: statische Dateien direkt ausliefern.
if (PHP_SAPI === 'cli-server' && $path !== '/' && is_file(__DIR__ . $path)) {
    return false;
}

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');

if (str_starts_with($path, '/api/')) {
    $env = App::envFromSystem();
    $app = new App($env);
    $session = new NativeSession(App::flag($env['SECURE_COOKIES'] ?? false));
    (new Kernel($app))->handle(Request::fromGlobals(), $session)->send();
    return;
}

// Alle übrigen Pfade liefern die Single-Page-Anwendung aus.
$assetVersion = substr(hash('crc32b', (string) @filemtime(__DIR__ . '/js/app.js') . (string) @filemtime(__DIR__ . '/css/app.css')), 0, 8);
header('Content-Type: text/html; charset=utf-8');
$importMap = '{"imports":{"three":"/js/vendor/three.module.min.js"}}';
$importMapHash = base64_encode(hash('sha256', $importMap, true));
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-$importMapHash'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
header('Cache-Control: no-cache');
?>
<!DOCTYPE html>
<html lang="de">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>AETERNIS – Beyond the Stars</title>
    <meta name="description" content="AETERNIS – persistentes Weltraum-Strategiespiel">
    <link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="/css/app.css?v=<?= htmlspecialchars($assetVersion, ENT_QUOTES) ?>">
    <script type="importmap"><?= $importMap ?></script>
</head>
<body>
    <div id="starfield" aria-hidden="true"></div>
    <div id="app" class="app-loading">
        <div class="boot">
            <div class="boot-logo">AETERNIS</div>
            <div class="boot-sub">Beyond the Stars</div>
            <div class="boot-bar"><span></span></div>
        </div>
    </div>
    <noscript>AETERNIS benötigt JavaScript und WebGL.</noscript>
    <script type="module" src="/js/app.js?v=<?= htmlspecialchars($assetVersion, ENT_QUOTES) ?>"></script>
</body>
</html>
