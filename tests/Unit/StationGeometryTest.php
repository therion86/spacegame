<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\Stations\StationGeometry as G;
use PHPUnit\Framework\TestCase;

final class StationGeometryTest extends TestCase
{
    public function testTwentyFourProperRotationsWithExactEulerRoundTrip(): void
    {
        $rots = G::rotations();
        self::assertCount(24, $rots);
        self::assertCount(24, array_unique(array_map('json_encode', $rots)));
        foreach ($rots as $r) {
            $e = G::toEuler($r);
            foreach ($e as $deg) {
                self::assertSame(0, $deg % 90, 'nur Vielfache von 90°');
            }
            self::assertSame($r, G::fromEuler($e), 'Euler-Winkel stellen die Drehung exakt wieder her');
        }
    }

    public function testCorridorOnCoreFacesOutwardAndTouches(): void
    {
        $core = ['pos' => [3, 0, 0], 'normal' => [1, 0, 0]];
        $in = ['pos' => [0, 0, -4], 'normal' => [0, 0, -1]];
        foreach (range(0, 3) as $roll) {
            $p = G::place(G::identity(), [0.0, 0.0, 0.0], $core, $in, $roll);
            self::assertSame([7.0, 0.0, 0.0], $p['t'], 'Mitte des Korridors 4 m vor dem Kern');
            $box = G::aabb($p['r'], $p['t'], [2, 2, 8]);
            self::assertSame([3.0, -1.0, -1.0], $box['min']);
            self::assertSame([11.0, 1.0, 1.0], $box['max']);
            // Der eigene Anschlusspunkt liegt genau auf dem des Kerns, Normalen entgegengesetzt
            $w = G::pointWorld($p['r'], $p['t'], $in);
            self::assertSame([3.0, 0.0, 0.0], $w['pos']);
            self::assertSame([-1, 0, 0], $w['normal']);
            // Berührung ist keine Kollision
            self::assertFalse(G::overlaps($box, G::aabb(G::identity(), [0.0, 0.0, 0.0], [6, 6, 6])));
        }
        // Rollen drehen das Paneel um die Anschlussachse: Breite liegt abwechselnd auf y und z
        $panel = ['pos' => [0, 0, -2], 'normal' => [0, 0, -1]];
        $a = G::aabb(G::place(G::identity(), [0.0, 0.0, 0.0], $core, $panel, 0)['r'], [0.0, 0.0, 0.0], [12, 0.3, 4]);
        $b = G::aabb(G::place(G::identity(), [0.0, 0.0, 0.0], $core, $panel, 1)['r'], [0.0, 0.0, 0.0], [12, 0.3, 4]);
        self::assertNotEquals($a, $b);
        self::assertEqualsWithDelta(12.0, max($a['max'][1] - $a['min'][1], $a['max'][2] - $a['min'][2]), 1e-9);
    }

    public function testOverlapDetectsPenetration(): void
    {
        $a = ['min' => [0.0, 0.0, 0.0], 'max' => [2.0, 2.0, 2.0]];
        self::assertTrue(G::overlaps($a, ['min' => [1.0, 1.0, 1.0], 'max' => [3.0, 3.0, 3.0]]));
        self::assertFalse(G::overlaps($a, ['min' => [2.0, 0.0, 0.0], 'max' => [4.0, 2.0, 2.0]]));
    }

    /** Fixwerte, die tests/js/stationGeometry.test.mjs identisch erwartet (PHP und JS rechnen gleich). */
    public function testFixtureSharedWithClient(): void
    {
        $p = G::place(G::identity(), [0.0, 0.0, 0.0], ['pos' => [0, 3, 0], 'normal' => [0, 1, 0]], ['pos' => [0, 0, -2], 'normal' => [0, 0, -1]], 1);
        $q = G::place($p['r'], $p['t'], ['pos' => [1, 0, 0], 'normal' => [1, 0, 0]], ['pos' => [0, -1.5, 0], 'normal' => [0, -1, 0]], 3);
        self::assertSame(['r' => [[0, -1, 0], [0, 0, 1], [-1, 0, 0]], 't' => [0.0, 5.0, 0.0]], ['r' => $p['r'], 't' => $p['t']]);
        self::assertSame([-90, 0, 90], G::toEuler($p['r']));
        self::assertSame(['r' => [[0, 0, -1], [1, 0, 0], [0, -1, 0]], 't' => [0.0, 5.0, -2.5]], ['r' => $q['r'], 't' => $q['t']]);
        self::assertSame([-90, -90, 0], G::toEuler($q['r']));
    }
}
