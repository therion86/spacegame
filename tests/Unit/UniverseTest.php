<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\GameEngine\Content;
use Aeternis\Planets\PlanetGenerator;
use Aeternis\Universe\Coordinate;
use Aeternis\Universe\Rng;
use Aeternis\Universe\UniverseGenerator;
use PHPUnit\Framework\TestCase;

final class UniverseTest extends TestCase
{
    private function gen(): UniverseGenerator
    {
        $content = new Content(dirname(__DIR__, 2) . '/config');
        return new UniverseGenerator($content->universeConfig(), new PlanetGenerator());
    }

    public function testRngIsDeterministicAndKeySensitive(): void
    {
        $a = Rng::fromKey('42|v1|G-001');
        $b = Rng::fromKey('42|v1|G-001');
        $c = Rng::fromKey('42|v1|G-002');
        $seqA = [$a->nextUint32(), $a->nextUint32(), $a->nextUint32()];
        $seqB = [$b->nextUint32(), $b->nextUint32(), $b->nextUint32()];
        $seqC = [$c->nextUint32(), $c->nextUint32(), $c->nextUint32()];
        self::assertSame($seqA, $seqB);
        self::assertNotSame($seqA, $seqC);
    }

    public function testRngRangesAreRespected(): void
    {
        $r = Rng::fromKey('range');
        for ($i = 0; $i < 2000; $i++) {
            $f = $r->float();
            self::assertGreaterThanOrEqual(0.0, $f);
            self::assertLessThan(1.0, $f);
            $n = $r->int(3, 7);
            self::assertGreaterThanOrEqual(3, $n);
            self::assertLessThanOrEqual(7, $n);
        }
    }

    public function testCoordinateRoundTrip(): void
    {
        foreach (['G-001', 'G-003/SEC-0042', 'G-001/SEC-0042/SYS-0003', 'G-016/SEC-4095/SYS-0020/P-12', 'G-001/SEC-0000/SYS-0001/P-03/M-01'] as $s) {
            self::assertSame($s, (string) Coordinate::parse($s));
        }
        self::assertSame('G-001/SEC-0042/SYS-0003', (string) Coordinate::parse('G-001/SEC-0042/SYS-0003/P-03')->systemCoord());
    }

    public function testInvalidCoordinatesAreRejected(): void
    {
        foreach (['', 'G-0', 'X-001', 'G-001/SEC-ABCD', 'G-001/SYS-0001', "G-001/SEC-0001/SYS-0001/P-01'--"] as $bad) {
            try {
                Coordinate::parse($bad);
                self::fail("Koordinate akzeptiert: $bad");
            } catch (\InvalidArgumentException) {
                self::addToAssertionCount(1);
            }
        }
    }

    public function testSameSeedSameUniverse(): void
    {
        $g1 = $this->gen();
        $g2 = $this->gen();
        self::assertSame($g1->galaxies(1234), $g2->galaxies(1234));
        self::assertSame($g1->system(1234, 1, 2080, 1), $g2->system(1234, 1, 2080, 1));
        self::assertNotSame($g1->galaxies(1234), $g1->galaxies(1235));
    }

    public function testUniverseScaleIsLarge(): void
    {
        $g = $this->gen();
        self::assertSame(16, $g->galaxyCount());
        $counts = $g->sectorCounts(777, 1);
        self::assertCount(64 * 64, $counts);
        $systems = array_sum($counts);
        self::assertGreaterThan(2000, $systems, 'Eine Galaxie muss tausende Systeme enthalten');
        foreach ($counts as $n) {
            self::assertLessThanOrEqual(20, $n);
        }
    }

    public function testBodiesHaveConsistentDna(): void
    {
        $g = $this->gen();
        $checked = 0;
        for ($sector = 2000; $sector < 2200 && $checked < 150; $sector++) {
            for ($s = 1; $s <= $g->systemCount(99, 1, $sector); $s++) {
                $sys = $g->system(99, 1, $sector, $s);
                self::assertCount($sys['planet_count'], $sys['bodies']);
                $prevOrbit = 0.0;
                foreach ($sys['bodies'] as $i => $b) {
                    $checked++;
                    self::assertSame((string) new Coordinate(1, $sector, $s, $i + 1), $b['coord']);
                    self::assertGreaterThan($prevOrbit, $b['orbit_au']);
                    $prevOrbit = $b['orbit_au'];
                    self::assertArrayHasKey('visual', $b);
                    self::assertGreaterThanOrEqual(0, $b['fields']);
                    if (in_array($b['type'], ['gas_giant', 'ice_giant', 'asteroid_belt'], true)) {
                        self::assertFalse($b['colonizable'], $b['type'] . ' darf nicht direkt besiedelbar sein');
                    }
                    foreach ($b['moons'] as $m) {
                        self::assertStringStartsWith($b['coord'] . '/M-', $m['coord']);
                    }
                    self::assertSame($b, $g->body(99, Coordinate::parse($b['coord'])));
                }
            }
        }
        self::assertGreaterThan(50, $checked);
    }

    public function testNonexistentBodyThrows(): void
    {
        $this->expectException(\OutOfRangeException::class);
        $this->gen()->body(1, new Coordinate(1, 2080, 1, 13));
    }
}
