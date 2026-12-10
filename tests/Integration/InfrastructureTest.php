<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Application\App;
use Aeternis\Infrastructure\Backup\BackupService;
use Aeternis\Infrastructure\Database\Database;
use Aeternis\Simulation\GameClock;
use Aeternis\Tests\Support\GameTestCase;

final class InfrastructureTest extends GameTestCase
{
    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir() . '/aeternis-test-' . bin2hex(random_bytes(4));
        mkdir($this->dir, 0777, true);
    }

    protected function tearDown(): void
    {
        foreach (glob($this->dir . '/*') ?: [] as $f) {
            @unlink($f);
        }
        @rmdir($this->dir);
    }

    public function testMigrationsAreIdempotentAndChecksummed(): void
    {
        self::assertSame([], $this->app->migrator()->pending());
        self::assertSame([], $this->app->migrator()->migrate());
        self::assertSame('ok', $this->app->db->fetchValue('PRAGMA integrity_check'));
        self::assertSame(0, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM pragma_foreign_key_check'));
        self::assertSame(1, (int) $this->app->db->fetchValue('PRAGMA foreign_keys'));
    }

    public function testFileDatabaseUsesWal(): void
    {
        $db = new Database($this->dir . '/wal.sqlite');
        self::assertSame('wal', strtolower((string) $db->fetchValue('PRAGMA journal_mode')));
        self::assertGreaterThanOrEqual(1000, (int) $db->fetchValue('PRAGMA busy_timeout'));
    }

    public function testTransactionRollsBackOnError(): void
    {
        $db = $this->app->db;
        try {
            $db->transaction(function (Database $db): void {
                $db->execute("INSERT INTO users (username, password_hash, created_at) VALUES ('rollback', 'x', 'now')");
                throw new \RuntimeException('boom');
            });
        } catch (\RuntimeException) {
        }
        self::assertNull($db->fetchOne("SELECT 1 FROM users WHERE username = 'rollback'"));
        // Folgetransaktion funktioniert
        $db->transaction(fn (Database $db) => $db->execute("INSERT INTO users (username, password_hash, created_at) VALUES ('after', 'x', 'now')"));
        self::assertNotNull($db->fetchOne("SELECT 1 FROM users WHERE username = 'after'"));
    }

    public function testResourceBalancesCannotGoNegative(): void
    {
        $f = $this->foundedWorld();
        $this->expectException(\PDOException::class);
        $this->app->db->execute("UPDATE resource_balances SET amount = -1 WHERE holder_type = 'colony' AND holder_id = ?", [$f['colony_id']]);
    }

    public function testBackupAndRestoreRoundTrip(): void
    {
        $path = $this->dir . '/live.sqlite';
        $clock = new GameClock();
        $clock->freeze(self::T0);
        $app = new App(['DEV_MODE' => '1'], new Database($path), $clock);
        $app->migrator()->migrate();
        $app->installDefinitions();
        $uid = (int) $app->users->localDefault()['id'];
        $w = $app->worlds->create($uid, ['name' => 'Backup', 'empire_name' => 'Archiv', 'species_id' => 'terran', 'seed' => 'b']);

        $svc = new BackupService($app->db, $this->dir);
        $b = $svc->create('test');
        self::assertSame('ok', $b['integrity']);
        self::assertFileExists($b['path']);

        $restoreTarget = $this->dir . '/restored.sqlite';
        BackupService::restore($b['path'], $restoreTarget);
        $restored = new Database($restoreTarget);
        self::assertSame('Backup', $restored->fetchValue('SELECT name FROM worlds WHERE id = ?', [$w['id']]));

        file_put_contents($this->dir . '/broken.sqlite', 'not a database');
        self::assertNotSame('ok', BackupService::verify($this->dir . '/broken.sqlite'));
        $this->expectException(\RuntimeException::class);
        BackupService::restore($this->dir . '/broken.sqlite', $restoreTarget);
    }
}
