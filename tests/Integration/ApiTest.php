<?php

declare(strict_types=1);

namespace Aeternis\Tests\Integration;

use Aeternis\Http\Kernel;
use Aeternis\Http\Request;
use Aeternis\Security\ArraySession;
use Aeternis\Tests\Support\GameTestCase;

/** End-to-End über den HTTP-Kernel (ohne Webserver): echte Routen, CSRF, Validierung, Fehlercodes. */
final class ApiTest extends GameTestCase
{
    private Kernel $kernel;
    private ArraySession $session;
    private ?string $csrf = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->kernel = new Kernel($this->app);
        $this->session = new ArraySession();
    }

    /** @return array{0:int, 1:mixed} */
    private function call(string $method, string $path, mixed $body = null, array $query = [], bool $withCsrf = true, array $extraHeaders = []): array
    {
        $headers = ['content-type' => 'application/json'] + $extraHeaders;
        if ($withCsrf && $this->csrf !== null) {
            $headers['x-csrf-token'] = $this->csrf;
        }
        $r = $this->kernel->handle(new Request($method, $path, $query, $headers, $body === null ? '' : json_encode($body, JSON_THROW_ON_ERROR)), $this->session);
        return [$r->status, $r->decoded()];
    }

    private function boot(): void
    {
        [$s, $d] = $this->call('GET', '/api/v1/session');
        self::assertSame(200, $s);
        $this->csrf = $d['csrf_token'];
    }

    public function testHealthAndMeta(): void
    {
        [$s, $d] = $this->call('GET', '/api/v1/health');
        self::assertSame(200, $s);
        [$s, $d] = $this->call('GET', '/api/v1/meta');
        self::assertSame(200, $s);
        self::assertArrayHasKey('species', $d);
        [$s] = $this->call('GET', '/api/v1/does-not-exist');
        self::assertSame(404, $s);
    }

    public function testMutationsRequireCsrf(): void
    {
        $this->boot();
        [$s, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'X'], [], false);
        self::assertSame(403, $s);
        self::assertSame('CSRF_INVALID', $d['error']['code']);
    }

    public function testValidationErrors(): void
    {
        $this->boot();
        [$s, $d] = $this->call('POST', '/api/v1/worlds', ['name' => '<script>', 'empire_name' => 'Ok Name', 'species_id' => 'terran']);
        self::assertSame(422, $s);
        [$s, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Gut', 'empire_name' => 'Ok Name', 'species_id' => 'nope']);
        self::assertSame(422, $s);
        self::assertSame('VALIDATION', $d['error']['code']);
    }

    public function testFullGameFlow(): void
    {
        $this->boot();
        [$s, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Flow', 'empire_name' => 'Flussreich', 'species_id' => 'elyndra', 'seed' => 'flow', 'speed' => 1]);
        self::assertSame(201, $s, json_encode($d));
        $wid = $d['world']['id'];

        [$s, $gal] = $this->call('GET', "/api/v1/worlds/$wid/galaxies/1");
        self::assertSame(200, $s);
        self::assertCount(4096, $gal['counts']);

        $coord = $this->findHomeworldCoord((int) $d['world']['seed'], 'elyndra');
        $sys = substr($coord, 0, strrpos($coord, '/'));
        [$s, $sd] = $this->call('GET', "/api/v1/worlds/$wid/system", null, ['coord' => $sys]);
        self::assertSame(200, $s);
        $eligible = array_values(array_filter($sd['bodies'], fn ($b) => $b['coord'] === $coord));
        self::assertTrue($eligible[0]['homeworld_eligible']);

        [$s, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $coord, 'colony_name' => 'Lichtwiege']);
        self::assertSame(201, $s, json_encode($fd));
        $cid = $fd['colony_id'];

        [$s, $cv] = $this->call('GET', "/api/v1/colonies/$cid");
        self::assertSame(200, $s);
        self::assertTrue($cv['colony']['is_homeworld']);
        self::assertGreaterThan(0, $cv['colony']['resources']['metal']['amount']);

        // Besitzerangaben im System enthalten die Spezies (Siedlungsstil der Darstellung)
        [$s, $sd2] = $this->call('GET', "/api/v1/worlds/$wid/system", null, ['coord' => $sys]);
        $home = array_values(array_filter($sd2['bodies'], fn ($b) => $b['coord'] === $coord))[0];
        self::assertSame('elyndra', $home['owner']['species_id']);
        // Sichtbare Infrastruktur (Satelliten, Flugverkehr) aus den Technologien des Besitzers
        self::assertSame(['satellites' => 0, 'air_traffic' => 0], $home['owner']['orbital']);
        self::assertSame(['satellites' => 0, 'air_traffic' => 0], $cv['colony']['orbital']);
        $empireId = (int) $this->app->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [$cid]);
        $this->app->db->execute("INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, 'satellite_technology', 4, 0), (?, 'flight_control', 2, 0)", [$empireId, $empireId]);
        [, $sd3] = $this->call('GET', "/api/v1/worlds/$wid/system", null, ['coord' => $sys]);
        $home = array_values(array_filter($sd3['bodies'], fn ($b) => $b['coord'] === $coord))[0];
        self::assertSame(['satellites' => 4, 'air_traffic' => 2], $home['owner']['orbital']);

        [$s, $bd] = $this->call('GET', "/api/v1/colonies/$cid/buildings");
        self::assertSame(200, $s);
        self::assertNotEmpty($bd['buildings']);

        [$s, $od] = $this->call('POST', '/api/v1/build-orders', ['colony_id' => $cid, 'building_id' => 'metal_mine']);
        self::assertSame(201, $s, json_encode($od));

        [$s, $ad] = $this->call('POST', "/api/v1/colonies/$cid/abandon");
        self::assertSame(403, $s);
        self::assertSame('HOMEWORLD_PROTECTED', $ad['error']['code']);

        [$s, $dv] = $this->call('POST', "/api/v1/worlds/$wid/dev/advance", ['hours' => 24]);
        self::assertSame(200, $s, json_encode($dv));

        [$s, $cv2] = $this->call('GET', "/api/v1/colonies/$cid");
        self::assertSame($cv['colony']['levels']['metal_mine'] + 1, $cv2['colony']['levels']['metal_mine']);

        [$s, $nd] = $this->call('GET', "/api/v1/worlds/$wid/notifications");
        self::assertSame(200, $s);
        self::assertNotEmpty($nd['notifications']);

        [$s, $ex] = $this->call('GET', "/api/v1/worlds/$wid/export");
        self::assertSame(200, $s);
        self::assertSame('aeternis-save', $ex['format']);
        [$s, $im] = $this->call('POST', '/api/v1/worlds/import', $ex);
        self::assertSame(201, $s, json_encode($im));

        [$s] = $this->call('DELETE', "/api/v1/worlds/$wid");
        self::assertSame(200, $s);
        [$s] = $this->call('GET', "/api/v1/worlds/$wid");
        self::assertSame(404, $s);
    }

    public function testResearchEndpoints(): void
    {
        $this->boot();
        [$s, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Lab', 'empire_name' => 'Laborreich', 'species_id' => 'terran', 'seed' => 'lab', 'speed' => 1]);
        self::assertSame(201, $s);
        $wid = $d['world']['id'];
        [$s, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Wissen']);
        self::assertSame(201, $s);
        $cid = $fd['colony_id'];

        [$s, $rd] = $this->call('GET', "/api/v1/worlds/$wid/research");
        self::assertSame(200, $s);
        self::assertNotEmpty($rd['technologies']);
        self::assertArrayHasKey('research_points', $rd);

        // Ohne Labor: Voraussetzung fehlt
        [$s, $err] = $this->call('POST', '/api/v1/research-orders', ['colony_id' => $cid, 'technology_id' => 'basic_science']);
        self::assertSame(422, $s);
        self::assertSame('REQUIREMENTS_NOT_MET', $err['error']['code']);

        $this->app->db->execute('INSERT INTO building_instances (colony_id, building_id, level, enabled) VALUES (?, ?, 1, 1)', [$cid, 'research_lab']);
        $this->app->ledger->credit($wid, 'colony', $cid, ['research_points' => 1_000_000], 'test', null, null, $this->clock->realNowMs());

        [$s] = $this->call('POST', '/api/v1/research-orders', ['colony_id' => $cid, 'technology_id' => 'basic_science'], [], false);
        self::assertSame(403, $s, 'CSRF ist Pflicht');
        [$s, $od] = $this->call('POST', '/api/v1/research-orders', ['colony_id' => $cid, 'technology_id' => 'basic_science']);
        self::assertSame(201, $s, json_encode($od));
        [$s, $rd] = $this->call('GET', "/api/v1/worlds/$wid/research");
        self::assertCount(1, $rd['queue']);

        // Fremder Benutzer sieht und storniert den Auftrag nicht
        $other = $this->app->users->register('forscherfremd', 'sehr-geheimes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        [$s] = $this->call('DELETE', '/api/v1/research-orders/' . $od['order']['id']);
        self::assertSame(404, $s);
        $this->session->set('user_id', $this->userId());

        [$s, $cd] = $this->call('DELETE', '/api/v1/research-orders/' . $od['order']['id']);
        self::assertSame(200, $s, json_encode($cd));
        self::assertGreaterThan(0, $cd['refund']['research_points']);
    }

    public function testShipyardEndpoints(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Werft', 'empire_name' => 'Werftreich', 'species_id' => 'terran', 'seed' => 'yard', 'speed' => 1]);
        $wid = $d['world']['id'];
        [, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Dock']);
        $cid = $fd['colony_id'];

        [$s, $yd] = $this->call('GET', "/api/v1/colonies/$cid/shipyard");
        self::assertSame(200, $s);
        self::assertSame(0, $yd['shipyard_level']);
        self::assertNotEmpty($yd['ships']);
        self::assertFalse($yd['ships'][0]['available']);

        [$s, $err] = $this->call('POST', '/api/v1/ship-orders', ['colony_id' => $cid, 'ship_id' => 'probe', 'quantity' => 1]);
        self::assertSame(422, $s);
        self::assertSame('NO_SHIPYARD', $err['error']['code']);

        $this->app->db->execute("INSERT INTO building_instances (colony_id, building_id, level, enabled) VALUES (?, 'shipyard', 1, 1)", [$cid]);
        $empireId = (int) $this->app->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [$cid]);
        $this->app->db->execute("INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, 'space_engineering', 1, 0)", [$empireId]);
        $this->app->ledger->credit($wid, 'colony', $cid, ['metal' => 10_000_000, 'crystals' => 10_000_000, 'deuterium' => 10_000_000], 'test', null, null, $this->clock->realNowMs());

        [$s] = $this->call('POST', '/api/v1/ship-orders', ['colony_id' => $cid, 'ship_id' => 'probe', 'quantity' => 2], [], false);
        self::assertSame(403, $s, 'CSRF ist Pflicht');
        [$s, $err] = $this->call('POST', '/api/v1/ship-orders', ['colony_id' => $cid, 'ship_id' => 'probe', 'quantity' => '2']);
        self::assertSame(422, $s);
        self::assertSame('INVALID_QUANTITY', $err['error']['code']);
        [$s, $od] = $this->call('POST', '/api/v1/ship-orders', ['colony_id' => $cid, 'ship_id' => 'probe', 'quantity' => 2]);
        self::assertSame(201, $s, json_encode($od));
        self::assertSame(2, $od['order']['quantity']);
        [, $yd] = $this->call('GET', "/api/v1/colonies/$cid/shipyard");
        self::assertCount(1, $yd['queue']);
        self::assertSame(2, array_column($yd['ships'], null, 'id')['probe']['queued']);

        // Meta kennt die Schiffstypen, die Forschung nennt die Freischaltungen
        [, $meta] = $this->call('GET', '/api/v1/meta');
        self::assertSame('Erkundungssonde', $meta['ships']['probe']['name']);

        // Fremder Benutzer sieht weder Werft noch Auftrag
        $other = $this->app->users->register('werftfremd', 'sehr-geheimes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        [$s] = $this->call('GET', "/api/v1/colonies/$cid/shipyard");
        self::assertSame(404, $s);
        [$s] = $this->call('DELETE', '/api/v1/ship-orders/' . $od['order']['id']);
        self::assertSame(404, $s);
        [$s] = $this->call('POST', '/api/v1/ship-orders', ['colony_id' => $cid, 'ship_id' => 'probe', 'quantity' => 1]);
        self::assertSame(404, $s);
        $this->session->set('user_id', $this->userId());

        [$s, $cd] = $this->call('DELETE', '/api/v1/ship-orders/' . $od['order']['id']);
        self::assertSame(200, $s, json_encode($cd));
        self::assertSame(2, $cd['cancelled']);
        // Das erste Schiff läuft womöglich schon (Echtzeit): dann 75 % für dieses, 100 % für das zweite
        self::assertEquals($cd['in_progress'] ? 240 + 180 : 480, $cd['refund']['crystals']);
    }

    public function testSectorSuitabilityMatchesSystemEligibility(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Konsistenz', 'empire_name' => 'Prüfreich', 'species_id' => 'terran', 'seed' => 'consistency']);
        $wid = $d['world']['id'];
        $checked = 0;
        for ($sec = 2000; $sec < 2200 && $checked < 40; $sec++) {
            [, $sector] = $this->call('GET', "/api/v1/worlds/$wid/galaxies/1/sectors/$sec");
            foreach ($sector['systems'] as $sys) {
                [, $full] = $this->call('GET', "/api/v1/worlds/$wid/system", null, ['coord' => $sys['coord']]);
                $eligible = count(array_filter($full['bodies'], fn ($b) => $b['homeworld_eligible']));
                self::assertSame($sys['suitable_count'], $eligible, $sys['coord']);
                $checked++;
            }
        }
        self::assertGreaterThan(10, $checked);
    }

    public function testIdempotencyKeyPreventsDuplicateOrders(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Idem', 'empire_name' => 'Einmalreich', 'species_id' => 'terran', 'seed' => 'idem']);
        $wid = $d['world']['id'];
        [, $f] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Heim']);
        $body = ['colony_id' => $f['colony_id'], 'building_id' => 'metal_mine'];
        $h = ['idempotency-key' => 'order-abc-12345'];
        [$s1, $r1] = $this->call('POST', '/api/v1/build-orders', $body, [], true, $h);
        [$s2, $r2] = $this->call('POST', '/api/v1/build-orders', $body, [], true, $h);
        self::assertSame(201, $s1);
        self::assertSame(201, $s2);
        self::assertSame($r1, $r2);
        self::assertSame(1, (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM build_orders'));
        [$s3, $r3] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => 'G-001/SEC-0000/SYS-0001/P-01', 'colony_name' => 'X'], [], true, $h);
        self::assertSame(409, $s3);
        self::assertSame('IDEMPOTENCY_CONFLICT', $r3['error']['code']);
    }

    public function testFogOfWarHidesUndiscoveredBodies(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Fog', 'empire_name' => 'Nebelreich', 'species_id' => 'terran', 'seed' => 'fog']);
        $wid = $d['world']['id'];
        $coord = $this->findHomeworldCoord((int) $d['world']['seed']);
        $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $coord, 'colony_name' => 'Heim']);
        // Ein weit entferntes System (andere Galaxie)
        [$s, $far] = $this->call('GET', "/api/v1/worlds/$wid/system", null, ['coord' => 'G-009/SEC-2080/SYS-0001']);
        if ($s === 404) {
            self::markTestSkipped('Zufällig kein System an dieser Koordinate');
        }
        self::assertSame(200, $s);
        self::assertFalse($far['known']);
        self::assertSame([], $far['bodies']);
    }

    public function testFleetEndpoints(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Flotte', 'empire_name' => 'Flottenreich', 'species_id' => 'terran', 'seed' => 'fleet-api', 'speed' => 1]);
        $wid = $d['world']['id'];
        [, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Hafen']);
        $cid = $fd['colony_id'];
        $home = (string) $this->app->db->fetchValue('SELECT b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.id = ?', [$cid]);

        [$s, $ov] = $this->call('GET', "/api/v1/worlds/$wid/fleets");
        self::assertSame(200, $s);
        self::assertSame([], $ov['fleets']);
        self::assertSame(['explore', 'transport', 'station', 'colonize', 'construct'], $ov['missions']);
        self::assertContains('metal', $ov['transportable']);
        self::assertNotContains('credits', $ov['transportable']);

        $this->app->db->execute("INSERT INTO ship_inventories (colony_id, ship_id, count) VALUES (?, 'probe', 2)", [$cid]);
        [$s] = $this->call('POST', '/api/v1/fleets', ['colony_id' => $cid, 'name' => 'Späher', 'ships' => ['probe' => 2]], [], false);
        self::assertSame(403, $s, 'CSRF ist Pflicht');
        [$s, $err] = $this->call('POST', '/api/v1/fleets', ['colony_id' => $cid, 'name' => 'Späher', 'ships' => ['probe' => 3]]);
        self::assertSame(422, $s);
        self::assertSame('NOT_ENOUGH_SHIPS', $err['error']['code']);
        [$s, $cr] = $this->call('POST', '/api/v1/fleets', ['colony_id' => $cid, 'name' => 'Späher', 'ships' => ['probe' => 2]]);
        self::assertSame(201, $s, json_encode($cr));
        $fid = $cr['fleet_id'];

        // Erkundung des Nachbarsystems im selben Sektor: Vorschau, Start, Übersicht
        $c = \Aeternis\Universe\Coordinate::parse($home);
        $target = sprintf('G-%03d/SEC-%04d/SYS-%04d', $c->galaxy, $c->sector, ($c->system + 1) % 2);
        $this->app->ledger->credit($wid, 'colony', $cid, ['deuterium' => 1_000_000], 'test', null, null, $this->clock->realNowMs());
        [$s, $pl] = $this->call('POST', "/api/v1/fleets/$fid/mission-plan", ['mission' => 'explore', 'target' => $target]);
        if ($s === 422 && in_array($pl['error']['code'], ['UNKNOWN_TARGET', 'INVALID_TARGET'], true)) {
            $target = sprintf('G-%03d/SEC-%04d/SYS-%04d', $c->galaxy, $c->sector, $c->system);
            [$s, $pl] = $this->call('POST', "/api/v1/fleets/$fid/mission-plan", ['mission' => 'explore', 'target' => $target]);
        }
        self::assertSame(200, $s, json_encode($pl));
        self::assertArrayNotHasKey('_fuel', $pl['plan'], 'interne Felder bleiben serverseitig');
        self::assertTrue($pl['plan']['can_launch']);
        [$s, $ld] = $this->call('POST', "/api/v1/fleets/$fid/missions", ['mission' => 'explore', 'target' => $target]);
        self::assertSame(201, $s, json_encode($ld));
        [, $ov] = $this->call('GET', "/api/v1/worlds/$wid/fleets");
        self::assertSame('in_flight', $ov['fleets'][0]['status']);
        self::assertSame('outbound', $ov['fleets'][0]['mission']['state']);

        // Fremder Benutzer erreicht die Flotte nicht
        $other = $this->app->users->register('flottenfremd', 'sehr-geheimes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        [$s] = $this->call('POST', "/api/v1/fleets/$fid/recall");
        self::assertSame(404, $s);
        [$s] = $this->call('GET', "/api/v1/worlds/$wid/fleets");
        self::assertSame(404, $s);
        $this->session->set('user_id', $this->userId());

        [$s, $rc] = $this->call('POST', "/api/v1/fleets/$fid/recall");
        self::assertSame(200, $s, json_encode($rc));
        [$s, $err] = $this->call('POST', "/api/v1/fleets/$fid/recall");
        self::assertSame(409, $s);
        self::assertSame('NOT_RECALLABLE', $err['error']['code']);
    }

    public function testRenamePlanetAndTowns(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Namen', 'empire_name' => 'Namensreich', 'species_id' => 'terran', 'seed' => 'namen', 'speed' => 1]);
        $wid = $d['world']['id'];
        [, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Anfang']);
        $cid = $fd['colony_id'];
        [, $v] = $this->call('GET', "/api/v1/colonies/$cid");
        $towns = $v['colony']['towns'];
        self::assertCount(8, $towns);
        self::assertCount(8, array_unique(array_column($towns, 'name')), 'erzeugte Namen sind verschieden');
        self::assertSame([false], array_values(array_unique(array_column($towns, 'custom'))));

        [$s, $r] = $this->call('POST', "/api/v1/colonies/$cid/rename", ['name' => '  Blaue   Perle ']);
        self::assertSame([200, 'Blaue Perle'], [$s, $r['name']]);
        [$s, $r] = $this->call('POST', "/api/v1/colonies/$cid/towns/2/rename", ['name' => 'Möwenfels']);
        self::assertSame(200, $s);
        self::assertSame(['slot' => 2, 'name' => 'Möwenfels', 'custom' => true], $r['towns'][2]);
        [, $v] = $this->call('GET', "/api/v1/colonies/$cid");
        self::assertSame('Blaue Perle', $v['colony']['name']);
        self::assertTrue($v['colony']['is_homeworld'], 'Schutz bleibt bestehen');
        self::assertSame('Möwenfels', $v['colony']['towns'][2]['name']);
        self::assertSame($towns[1], $v['colony']['towns'][1]);

        // Ungültige Eingaben ändern nichts
        foreach ([["rename", 'x'], ["rename", '<b>Welt</b>'], ["rename", str_repeat('a', 41)], ["towns/0/rename", '<i>'], ["towns/0/rename", 'a']] as [$path, $name]) {
            self::assertSame(422, $this->call('POST', "/api/v1/colonies/$cid/$path", ['name' => $name])[0], "$path $name");
        }
        self::assertSame(404, $this->call('POST', "/api/v1/colonies/$cid/towns/8/rename", ['name' => 'Zuviel'])[0]);
        self::assertSame(403, $this->call('POST', "/api/v1/colonies/$cid/rename", ['name' => 'Ohne Token'], [], false)[0]);
        $other = $this->app->users->register('fremder', 'ein-langes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        self::assertSame(404, $this->call('POST', "/api/v1/colonies/$cid/rename", ['name' => 'Geklaut'])[0]);
        self::assertSame(404, $this->call('POST', "/api/v1/colonies/$cid/towns/0/rename", ['name' => 'Geklaut'])[0]);
        $this->session->set('user_id', $this->userId());

        // Export und Import behalten die Namen; manipulierte Einträge werden abgelehnt
        $save = json_decode(json_encode($this->app->saves->export($wid), JSON_THROW_ON_ERROR), true);
        $copy = $this->app->saves->import($this->userId(), $save);
        $row = $this->app->db->fetchOne('SELECT id, name FROM colonies WHERE world_id = ?', [$copy]);
        self::assertSame('Blaue Perle', $row['name']);
        self::assertSame([2 => 'Möwenfels'], $this->app->colonies->townNames((int) $row['id']));
        foreach ([[2 => '<script>'], [9 => 'Zuviel'], ['x' => 'Falsch'], [0 => 7]] as $bad) {
            $save['colonies'][0]['town_names'] = $bad;
            try {
                $this->app->saves->import($this->userId(), $save);
                self::fail('Import angenommen: ' . json_encode($bad));
            } catch (\Aeternis\Domain\GameException $e) {
                self::assertSame('INVALID_SAVE', $e->errorCode);
            }
        }

        // Leerer Name stellt den erzeugten wieder her
        [$s, $r] = $this->call('POST', "/api/v1/colonies/$cid/towns/2/rename", ['name' => ' ']);
        self::assertSame([200, $towns[2]], [$s, $r['towns'][2]]);
    }

    public function testStationEndpoints(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Station', 'empire_name' => 'Orbitreich', 'species_id' => 'terran', 'seed' => 'station-api', 'speed' => 1]);
        $wid = $d['world']['id'];
        [, $fd] = $this->call('POST', "/api/v1/worlds/$wid/found", ['coord' => $this->findHomeworldCoord((int) $d['world']['seed']), 'colony_name' => 'Hafen']);
        $cid = $fd['colony_id'];
        $home = (string) $this->app->db->fetchValue('SELECT b.coord FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.id = ?', [$cid]);
        $empireId = (int) $this->app->db->fetchValue('SELECT empire_id FROM colonies WHERE id = ?', [$cid]);
        $this->app->db->execute("INSERT INTO empire_technologies (empire_id, technology_id, level, researched_at) VALUES (?, 'station_engineering', 1, 0)", [$empireId]);
        $this->app->ledger->credit($wid, 'colony', $cid, ['metal' => 10_000_000, 'crystals' => 10_000_000, 'deuterium' => 1_000_000], 'test', null, null, $this->clock->realNowMs());

        [$s, $ov] = $this->call('GET', "/api/v1/worlds/$wid/stations");
        self::assertSame(200, $s);
        self::assertSame([], $ov['stations']);
        $sid = $this->app->stations->found($wid, $empireId, \Aeternis\Universe\Coordinate::parse($home), 'Ankerpunkt', $this->clock->realNowMs());
        $this->clock->advance(2 * 3_600_000);

        [$s, $v] = $this->call('GET', "/api/v1/stations/$sid");
        self::assertSame(200, $s, json_encode($v));
        self::assertSame('Ankerpunkt', $v['station']['name']);
        self::assertSame('online', $v['station']['modules'][0]['status'], 'Kern nach dem Nachholen in Betrieb');
        $point = $v['station']['free_points'][0];
        $in = ['module_id' => 'corridor', 'parent_id' => $point['module_id'], 'point_id' => $point['point_id'], 'roll' => 0, 'payer' => $cid];

        [$s] = $this->call('POST', "/api/v1/stations/$sid/modules", $in, [], false);
        self::assertSame(403, $s, 'CSRF ist Pflicht');
        [$s, $pl] = $this->call('POST', "/api/v1/stations/$sid/module-plan", $in);
        self::assertSame(200, $s, json_encode($pl));
        self::assertTrue($pl['plan']['can_build']);
        [$s, $bd] = $this->call('POST', "/api/v1/stations/$sid/modules", $in);
        self::assertSame(201, $s, json_encode($bd));
        [$s, $err] = $this->call('POST', "/api/v1/stations/$sid/modules", $in);
        self::assertSame(409, $s);
        self::assertSame('POINT_OCCUPIED', $err['error']['code']);
        [$s, $err] = $this->call('POST', "/api/v1/stations/$sid/rename", ['name' => '<b>']);
        self::assertSame(422, $s, json_encode($err));

        // Fremder Benutzer erreicht die Station nicht
        $other = $this->app->users->register('stationsfremd', 'sehr-geheimes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        [$s] = $this->call('GET', "/api/v1/stations/$sid");
        self::assertSame(404, $s);
        [$s] = $this->call('DELETE', "/api/v1/stations/$sid/orders/{$bd['order']['order_id']}");
        self::assertSame(404, $s);
        $this->session->set('user_id', $this->userId());

        [$s, $cn] = $this->call('DELETE', "/api/v1/stations/$sid/orders/{$bd['order']['order_id']}");
        self::assertSame(200, $s, json_encode($cn));
        [, $v] = $this->call('GET', "/api/v1/stations/$sid");
        self::assertCount(1, $v['station']['modules']);
    }

    public function testOtherUsersCannotAccessWorld(): void
    {
        $this->boot();
        [, $d] = $this->call('POST', '/api/v1/worlds', ['name' => 'Privat', 'empire_name' => 'Geheimreich', 'species_id' => 'terran']);
        $wid = $d['world']['id'];
        $other = $this->app->users->register('fremder', 'sehr-geheimes-passwort');
        $this->session->set('user_id', (int) $other['id']);
        [$s] = $this->call('GET', "/api/v1/worlds/$wid");
        self::assertSame(404, $s);
    }
}
