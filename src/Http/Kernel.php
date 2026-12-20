<?php

declare(strict_types=1);

namespace Aeternis\Http;

use Aeternis\Application\App;
use Aeternis\Application\WorldService;
use Aeternis\Domain\GameException;
use Aeternis\Economy\Units;
use Aeternis\Security\RateLimiter;
use Aeternis\Security\Session;
use Throwable;

/**
 * HTTP-Einstiegspunkt der versionierten JSON-API (/api/v1/).
 * Enthält nur Transport-, Sicherheits- und Zuordnungslogik; Spielregeln liegen in den Domain-Services.
 */
final class Kernel
{
    private Router $router;
    private ?Session $session = null;
    /** @var array<string, mixed>|null */
    private ?array $user = null;

    public function __construct(private readonly App $app)
    {
        $this->router = new Router();
        $this->routes();
    }

    public function handle(Request $req, Session $session): Response
    {
        $this->session = $session;
        $this->user = null;
        try {
            [$handler, $params, $pathMatched] = $this->router->match($req->method, $req->path);
            if ($handler === null) {
                return $pathMatched
                    ? Response::error('METHOD_NOT_ALLOWED', 'Methode nicht erlaubt.', 405)
                    : Response::error('NOT_FOUND', 'Endpunkt nicht gefunden.', 404);
            }
            $req->params = $params;

            $limiter = new RateLimiter($session, $req->isMutating() ? 40 : 240, $req->isMutating() ? 4 : 40);
            if (!$limiter->allow($req->isMutating() ? 'write' : 'read')) {
                return Response::error('RATE_LIMITED', 'Zu viele Anfragen. Bitte kurz warten.', 429);
            }
            if ($req->isMutating()) {
                $this->assertCsrf($req);
            }
            return $handler($req);
        } catch (GameException $e) {
            return Response::error($e->errorCode, $e->getMessage(), $e->httpStatus, $e->details);
        } catch (\PDOException $e) {
            if (str_contains($e->getMessage(), 'HOMEWORLD_PROTECTED')) {
                return Response::error('HOMEWORLD_PROTECTED', 'Der Heimatplanet ist geschützt.', 403);
            }
            error_log('[aeternis] DB: ' . $e->getMessage());
            return Response::error('DATABASE_ERROR', 'Datenbankfehler. Bitte erneut versuchen.', 503);
        } catch (Throwable $e) {
            error_log('[aeternis] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
            return Response::error('INTERNAL_ERROR', 'Interner Fehler.', 500);
        }
    }

    // ------------------------------------------------------------------ Sicherheit

    private function csrfToken(): string
    {
        $t = $this->session?->get('csrf');
        if (!is_string($t) || strlen($t) !== 64) {
            $t = bin2hex(random_bytes(32));
            $this->session?->set('csrf', $t);
        }
        return $t;
    }

    private function assertCsrf(Request $req): void
    {
        $sent = $req->header('x-csrf-token') ?? '';
        if (!hash_equals($this->csrfToken(), $sent)) {
            throw new GameException('CSRF_INVALID', 'Sicherheitstoken ungültig. Bitte Seite neu laden.', 403);
        }
    }

    /** @return array<string, mixed> */
    private function user(): array
    {
        if ($this->user !== null) {
            return $this->user;
        }
        $id = $this->session?->get('user_id');
        if (is_int($id)) {
            $u = $this->app->users->find($id);
            if ($u !== null) {
                return $this->user = $u;
            }
        }
        if (App::flag($this->app->env['SINGLEPLAYER_AUTOLOGIN'] ?? true)) {
            $u = $this->app->users->localDefault();
            $this->session?->set('user_id', (int) $u['id']);
            return $this->user = $u;
        }
        throw new GameException('UNAUTHENTICATED', 'Bitte anmelden.', 401);
    }

    private function userId(): int
    {
        return (int) $this->user()['id'];
    }

    /**
     * Idempotenzschlüssel für kritische Aktionen: Wiederholte Anfragen mit demselben
     * Schlüssel liefern die gespeicherte Antwort, ohne die Aktion erneut auszuführen.
     * @param callable(): Response $fn
     */
    private function idempotent(Request $req, string $endpoint, callable $fn): Response
    {
        $key = $req->header('idempotency-key');
        if ($key === null || $key === '') {
            return $fn();
        }
        if (!preg_match('/^[A-Za-z0-9_-]{8,64}$/', $key)) {
            throw new GameException('VALIDATION', 'Ungültiger Idempotency-Key.', 400);
        }
        $uid = $this->userId();
        $prev = $this->app->db->fetchOne('SELECT * FROM idempotency_keys WHERE user_id = ? AND idem_key = ?', [$uid, $key]);
        if ($prev !== null) {
            if ($prev['endpoint'] !== $endpoint) {
                throw new GameException('IDEMPOTENCY_CONFLICT', 'Idempotency-Key wurde für eine andere Aktion verwendet.', 409);
            }
            return new Response((int) $prev['status_code'], (string) $prev['response_json'], ['Content-Type' => 'application/json; charset=utf-8', 'Idempotent-Replay' => 'true']);
        }
        $res = $fn();
        if ($res->status < 500) {
            $this->app->db->transaction(fn ($db) => $db->execute(
                'INSERT OR IGNORE INTO idempotency_keys (user_id, idem_key, endpoint, response_json, status_code, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [$uid, $key, $endpoint, $res->body, $res->status, $this->app->clock->realNowMs()],
            ));
        }
        return $res;
    }

    // ------------------------------------------------------------------ Hilfen

    /** @return array{0:array<string,mixed>,1:array<string,mixed>} world, empire */
    private function worldAndEmpire(Request $req): array
    {
        $world = $this->app->worlds->requireWorld($req->intParam('id'), $this->userId());
        $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
        return [$world, $empire];
    }

    /**
     * Verarbeitet überfällige Ereignisse einer Welt vor abhängigen Aktionen/Abfragen.
     * @return array<string, mixed>
     */
    private function catchUp(int $worldId): array
    {
        $r = $this->app->processor->processDue($worldId, (int) $this->app->content->balance('simulation')['event_batch_size']);
        return ['catching_up' => $r['remaining'] > 0, 'processed' => $r['processed'], 'remaining' => $r['remaining']];
    }

    /** @return array<string, mixed> */
    private function ownColony(int $colonyId): array
    {
        $row = $this->app->colonies->row($colonyId);
        if ((int) ($row['owner_user_id'] ?? 0) !== $this->userId() || (int) $row['is_ai'] === 1) {
            throw new GameException('NOT_FOUND', 'Kolonie nicht gefunden.', 404);
        }
        return $row;
    }

    /**
     * Station des angemeldeten Spielers; holt vorher fällige Ereignisse der Welt nach.
     * @return array{0: array<string, mixed>, 1: array<string, mixed>} Station und Welt
     */
    private function ownStation(int $stationId): array
    {
        $row = $this->app->db->fetchOne('SELECT world_id, empire_id FROM stations WHERE id = ?', [$stationId]);
        if ($row === null) {
            throw new GameException('NOT_FOUND', 'Station nicht gefunden.', 404);
        }
        $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
        $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
        if ((int) $empire['id'] !== (int) $row['empire_id']) {
            throw new GameException('NOT_FOUND', 'Station nicht gefunden.', 404);
        }
        $this->catchUp((int) $world['id']);
        return [$this->app->stations->row($stationId), $world];
    }

    /**
     * Flotte des angemeldeten Spielers; holt vorher fällige Ereignisse der Welt nach.
     * @return array{0: array<string, mixed>, 1: array<string, mixed>} Flotte und Welt
     */
    private function ownFleet(int $fleetId): array
    {
        $row = $this->app->db->fetchOne('SELECT world_id, empire_id FROM fleets WHERE id = ?', [$fleetId]);
        if ($row === null) {
            throw new GameException('NOT_FOUND', 'Flotte nicht gefunden.', 404);
        }
        $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
        $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
        if ((int) $empire['id'] !== (int) $row['empire_id']) {
            throw new GameException('NOT_FOUND', 'Flotte nicht gefunden.', 404);
        }
        $this->catchUp((int) $world['id']);
        $fleet = $this->app->db->fetchOne('SELECT * FROM fleets WHERE id = ?', [$fleetId]);
        if ($fleet === null) {
            throw new GameException('NOT_FOUND', 'Flotte nicht gefunden.', 404); // z. B. nach Kolonisierung aufgebraucht
        }
        return [$fleet, $world];
    }

    /**
     * @param array<string, mixed> $world
     * @return array<string, mixed>
     */
    private function timeInfo(array $world): array
    {
        return [
            'server_time' => $this->app->clock->worldNowMs($world),
            'real_time' => $this->app->clock->realNowMs(),
            'speed' => (int) $world['speed'],
        ];
    }

    // ------------------------------------------------------------------ Routen

    private function routes(): void
    {
        $r = $this->router;
        $api = '/api/v1';

        $r->add('GET', "$api/health", fn () => Response::json([
            'status' => 'ok',
            'version' => App::VERSION,
            'schema' => $this->app->migrator()->currentVersion(),
            'time' => $this->app->clock->realNowMs(),
        ]));

        $r->add('GET', "$api/session", fn () => Response::json([
            'user' => $this->publicUser(),
            'csrf_token' => $this->csrfToken(),
            'server_time' => $this->app->clock->realNowMs(),
            'version' => App::VERSION,
            'singleplayer' => App::flag($this->app->env['SINGLEPLAYER_AUTOLOGIN'] ?? true),
        ]));

        $r->add('POST', "$api/auth/register", function (Request $req) {
            $in = $req->json();
            $u = $this->app->users->register((string) ($in['username'] ?? ''), (string) ($in['password'] ?? ''));
            $this->session?->regenerate();
            $this->session?->set('user_id', (int) $u['id']);
            return Response::json(['user' => $u], 201);
        });
        $r->add('POST', "$api/auth/login", function (Request $req) {
            $in = $req->json();
            $u = $this->app->users->login((string) ($in['username'] ?? ''), (string) ($in['password'] ?? ''));
            $this->session?->regenerate();
            $this->session?->set('user_id', (int) $u['id']);
            return Response::json(['user' => $u]);
        });
        $r->add('POST', "$api/auth/logout", function () {
            $this->session?->destroy();
            return Response::json(['ok' => true]);
        });

        $r->add('GET', "$api/meta", fn () => Response::json($this->meta(), 200, ['Cache-Control' => 'private, max-age=60']));

        // ---------------- Spielstände
        $r->add('GET', "$api/worlds", fn () => Response::json(['worlds' => $this->app->worlds->listForUser($this->userId())]));
        $r->add('POST', "$api/worlds", fn (Request $req) => $this->idempotent($req, 'worlds.create', function () use ($req) {
            $w = $this->app->worlds->create($this->userId(), $req->json());
            return Response::json(['world' => $this->worldPayload($w)], 201);
        }));
        $r->add('POST', "$api/worlds/import", function (Request $req) {
            $id = $this->app->saves->import($this->userId(), $req->json());
            return Response::json(['world_id' => $id], 201);
        });
        $r->add('GET', "$api/worlds/{id}", function (Request $req) {
            [$world] = $this->worldAndEmpire($req);
            $sim = $this->catchUp((int) $world['id']);
            $this->app->worlds->touch((int) $world['id']);
            return Response::json(['world' => $this->worldPayload($world), 'simulation' => $sim]);
        });
        $r->add('DELETE', "$api/worlds/{id}", function (Request $req) {
            $this->app->worlds->delete($req->intParam('id'), $this->userId());
            return Response::json(['ok' => true]);
        });
        $r->add('POST', "$api/worlds/{id}/found", fn (Request $req) => $this->idempotent($req, 'worlds.found', function () use ($req) {
            $in = $req->json();
            $res = $this->app->worlds->foundHomeworld($req->intParam('id'), $this->userId(), (string) ($in['coord'] ?? ''), (string) ($in['colony_name'] ?? ''));
            return Response::json($res, 201);
        }));
        $r->add('GET', "$api/worlds/{id}/export", function (Request $req) {
            [$world] = $this->worldAndEmpire($req);
            $this->catchUp((int) $world['id']);
            return Response::json($this->app->saves->export((int) $world['id']), 200, [
                'Content-Disposition' => sprintf('attachment; filename="aeternis-world-%d.json"', (int) $world['id']),
            ]);
        });
        $r->add('POST', "$api/worlds/{id}/dev/advance", function (Request $req) {
            [$world] = $this->worldAndEmpire($req);
            $hours = (float) ($req->json()['hours'] ?? 0);
            $this->app->worlds->advanceTime((int) $world['id'], (int) round($hours * 3_600_000));
            $sim = $this->catchUp((int) $world['id']);
            return Response::json(['ok' => true, 'simulation' => $sim]);
        });

        // ---------------- Universum
        $r->add('GET', "$api/worlds/{id}/galaxies", function (Request $req) {
            [$world] = $this->worldAndEmpire($req);
            return Response::json(['galaxies' => $this->app->universeView->galaxies($world)], 200, ['Cache-Control' => 'private, max-age=300']);
        });
        $r->add('GET', "$api/worlds/{id}/galaxies/{g}", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            return Response::json($this->app->universeView->galaxyMap($world, $empire, $req->intParam('g')));
        });
        $r->add('GET', "$api/worlds/{id}/galaxies/{g}/sectors/{s}", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            return Response::json($this->app->universeView->sector($world, $empire, $req->intParam('g'), $req->intParam('s')));
        });
        $r->add('GET', "$api/worlds/{id}/system", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            return Response::json($this->app->universeView->system($world, $empire, (string) ($req->query['coord'] ?? '')));
        });

        // ---------------- Kolonien / Planeten
        $colonyView = function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            $sim = $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $now = $this->app->clock->worldNowMs($world);
            return Response::json([
                'colony' => $this->app->colonies->view((int) $row['id'], $now),
                'queue' => $this->app->buildQueue->pending((int) $row['id']),
                'time' => $this->timeInfo($world),
                'simulation' => $sim,
            ]);
        };
        $r->add('GET', "$api/colonies/{id}", $colonyView);
        $r->add('GET', "$api/planets/{id}", $colonyView);
        $r->add('GET', "$api/colonies/{id}/buildings", function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $now = $this->app->clock->worldNowMs($world);
            return Response::json([
                'buildings' => $this->app->buildQueue->catalogue((int) $row['id'], $now),
                'queue' => $this->app->buildQueue->pending((int) $row['id']),
                'queue_max' => (int) $this->app->content->balance('build_queue_max'),
                'time' => $this->timeInfo($world),
            ]);
        });

        // ---------------- Bauaufträge
        $r->add('POST', "$api/build-orders", fn (Request $req) => $this->idempotent($req, 'build-orders.create', function () use ($req) {
            $in = $req->json();
            $colonyId = (int) ($in['colony_id'] ?? 0);
            $row = $this->ownColony($colonyId);
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $order = $this->app->buildQueue->enqueue($colonyId, (string) ($in['building_id'] ?? ''), $this->app->clock->worldNowMs($world));
            return Response::json(['order' => $order, 'time' => $this->timeInfo($world)], 201);
        }));
        $r->add('DELETE', "$api/build-orders/{id}", function (Request $req) {
            $order = $this->app->db->fetchOne('SELECT colony_id FROM build_orders WHERE id = ?', [$req->intParam('id')]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Bauauftrag nicht gefunden.', 404);
            }
            $row = $this->ownColony((int) $order['colony_id']);
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $res = $this->app->buildQueue->cancel((int) $row['id'], $req->intParam('id'), $this->app->clock->worldNowMs($world));
            return Response::json($res);
        });

        // ---------------- Forschung (imperiumsweit)
        $r->add('GET', "$api/worlds/{id}/research", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            $sim = $this->catchUp((int) $world['id']);
            $now = $this->app->clock->worldNowMs($world);
            return Response::json($this->app->research->overview((int) $empire['id'], (int) $world['speed'], $now) + [
                'time' => $this->timeInfo($world),
                'simulation' => $sim,
            ]);
        });
        $r->add('POST', "$api/research-orders", fn (Request $req) => $this->idempotent($req, 'research-orders.create', function () use ($req) {
            $in = $req->json();
            $row = $this->ownColony((int) ($in['colony_id'] ?? 0));
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $order = $this->app->research->enqueue((int) $row['empire_id'], (int) $row['id'], (string) ($in['technology_id'] ?? ''), $this->app->clock->worldNowMs($world));
            return Response::json(['order' => $order, 'time' => $this->timeInfo($world)], 201);
        }));
        $r->add('DELETE', "$api/research-orders/{id}", function (Request $req) {
            $order = $this->app->db->fetchOne('SELECT world_id, empire_id FROM research_orders WHERE id = ?', [$req->intParam('id')]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Forschungsauftrag nicht gefunden.', 404);
            }
            $world = $this->app->worlds->requireWorld((int) $order['world_id'], $this->userId());
            $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
            if ((int) $empire['id'] !== (int) $order['empire_id']) {
                throw new GameException('NOT_FOUND', 'Forschungsauftrag nicht gefunden.', 404);
            }
            $this->catchUp((int) $world['id']);
            return Response::json($this->app->research->cancel((int) $empire['id'], $req->intParam('id'), $this->app->clock->worldNowMs($world)));
        });

        // ---------------- Orbitalwerft (je Kolonie)
        $r->add('GET', "$api/colonies/{id}/shipyard", function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            $sim = $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            return Response::json($this->app->shipyard->overview((int) $row['id']) + [
                'time' => $this->timeInfo($world),
                'simulation' => $sim,
            ]);
        });
        $r->add('POST', "$api/ship-orders", fn (Request $req) => $this->idempotent($req, 'ship-orders.create', function () use ($req) {
            $in = $req->json();
            $row = $this->ownColony((int) ($in['colony_id'] ?? 0));
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $qty = $in['quantity'] ?? 1;
            if (!is_int($qty)) {
                throw new GameException('INVALID_QUANTITY', 'Anzahl muss eine ganze Zahl sein.', 422);
            }
            $order = $this->app->shipyard->enqueue((int) $row['id'], (string) ($in['ship_id'] ?? ''), $qty, $this->app->clock->worldNowMs($world));
            return Response::json(['order' => $order, 'time' => $this->timeInfo($world)], 201);
        }));
        $r->add('DELETE', "$api/ship-orders/{id}", function (Request $req) {
            $order = $this->app->db->fetchOne('SELECT colony_id FROM ship_build_orders WHERE id = ?', [$req->intParam('id')]);
            if ($order === null) {
                throw new GameException('NOT_FOUND', 'Werftauftrag nicht gefunden.', 404);
            }
            $row = $this->ownColony((int) $order['colony_id']);
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            return Response::json($this->app->shipyard->cancel((int) $row['id'], $req->intParam('id'), $this->app->clock->worldNowMs($world)));
        });

        // ---------------- Flotten und Missionen (imperiumsweit)
        $r->add('GET', "$api/worlds/{id}/fleets", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            $sim = $this->catchUp((int) $world['id']);
            return Response::json($this->app->fleets->overview((int) $empire['id']) + [
                'time' => $this->timeInfo($world),
                'simulation' => $sim,
            ]);
        });
        $r->add('POST', "$api/fleets", fn (Request $req) => $this->idempotent($req, 'fleets.create', function () use ($req) {
            $in = $req->json();
            $row = $this->ownColony((int) ($in['colony_id'] ?? 0));
            $this->catchUp((int) $row['world_id']);
            $world = $this->app->worlds->requireWorld((int) $row['world_id'], $this->userId());
            $id = $this->app->fleets->create((int) $row['id'], (string) ($in['name'] ?? ''), (array) ($in['ships'] ?? []), $this->app->clock->worldNowMs($world));
            return Response::json(['fleet_id' => $id], 201);
        }));
        $r->add('POST', "$api/fleets/{id}/rename", function (Request $req) {
            [$fleet] = $this->ownFleet($req->intParam('id'));
            $this->app->fleets->rename((int) $fleet['id'], (string) ($req->json()['name'] ?? ''));
            return Response::json(['ok' => true]);
        });
        $r->add('POST', "$api/fleets/{id}/split", function (Request $req) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            $in = $req->json();
            $id = $this->app->fleets->split((int) $fleet['id'], (array) ($in['ships'] ?? []), (string) ($in['name'] ?? ''), $this->app->clock->worldNowMs($world));
            return Response::json(['fleet_id' => $id], 201);
        });
        $r->add('POST', "$api/fleets/{id}/merge", function (Request $req) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            [$other] = $this->ownFleet((int) ($req->json()['fleet_id'] ?? 0));
            $this->app->fleets->merge((int) $fleet['id'], (int) $other['id'], $this->app->clock->worldNowMs($world));
            return Response::json(['ok' => true]);
        });
        $r->add('DELETE', "$api/fleets/{id}", function (Request $req) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            $this->app->fleets->dissolve((int) $fleet['id'], $this->app->clock->worldNowMs($world));
            return Response::json(['ok' => true]);
        });
        $missionInput = static function (Request $req): array {
            $in = $req->json();
            return [
                (string) ($in['mission'] ?? ''),
                (string) ($in['target'] ?? ''),
                is_array($in['cargo'] ?? null) ? $in['cargo'] : [],
                is_string($in['colony_name'] ?? null) ? $in['colony_name'] : (is_string($in['station_name'] ?? null) ? $in['station_name'] : null),
            ];
        };
        $r->add('POST', "$api/fleets/{id}/mission-plan", function (Request $req) use ($missionInput) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            [$mission, $target, $cargo, $name] = $missionInput($req);
            $plan = $this->app->fleets->plan((int) $fleet['id'], $mission, $target, $cargo, $this->app->clock->worldNowMs($world), $name);
            return Response::json(['plan' => array_filter($plan, static fn ($k) => !str_starts_with((string) $k, '_'), ARRAY_FILTER_USE_KEY), 'time' => $this->timeInfo($world)]);
        });
        $r->add('POST', "$api/fleets/{id}/missions", fn (Request $req) => $this->idempotent($req, 'fleets.mission', function () use ($req, $missionInput) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            [$mission, $target, $cargo, $name] = $missionInput($req);
            $res = $this->app->fleets->launch((int) $fleet['id'], $mission, $target, $cargo, $this->app->clock->worldNowMs($world), $name);
            return Response::json(['mission' => $res, 'time' => $this->timeInfo($world)], 201);
        }));
        $r->add('POST', "$api/fleets/{id}/recall", function (Request $req) {
            [$fleet, $world] = $this->ownFleet($req->intParam('id'));
            return Response::json($this->app->fleets->recall((int) $fleet['id'], $this->app->clock->worldNowMs($world)));
        });

        // ---------------- Raumstationen (docs/STATION_SYSTEM.md)
        $r->add('GET', "$api/worlds/{id}/stations", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            $this->catchUp((int) $world['id']);
            return Response::json([
                'stations' => $this->app->stations->overview((int) $empire['id'], $this->app->clock->worldNowMs($world)),
                'time' => $this->timeInfo($world),
            ]);
        });
        $r->add('GET', "$api/stations/{id}", function (Request $req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json(['station' => $this->app->stations->view((int) $station['id'], $this->app->clock->worldNowMs($world)), 'time' => $this->timeInfo($world)]);
        });
        $r->add('POST', "$api/stations/{id}/rename", function (Request $req) {
            [$station] = $this->ownStation($req->intParam('id'));
            $this->app->stations->rename((int) $station['id'], (string) ($req->json()['name'] ?? ''));
            return Response::json(['ok' => true]);
        });
        $r->add('POST', "$api/stations/{id}/module-plan", function (Request $req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json(['plan' => $this->app->stations->planModule((int) $station['id'], $req->json(), $this->app->clock->worldNowMs($world))]);
        });
        $r->add('POST', "$api/stations/{id}/modules", fn (Request $req) => $this->idempotent($req, 'stations.module', function () use ($req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json(['order' => $this->app->stations->buildModule((int) $station['id'], $req->json(), $this->app->clock->worldNowMs($world))], 201);
        }));
        $r->add('POST', "$api/stations/{id}/modules/{module}/upgrade", fn (Request $req) => $this->idempotent($req, 'stations.upgrade', function () use ($req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json(['order' => $this->app->stations->upgradeModule((int) $station['id'], $req->intParam('module'), $req->json()['payer'] ?? null, $this->app->clock->worldNowMs($world))], 201);
        }));
        $r->add('POST', "$api/stations/{id}/modules/{module}/toggle", function (Request $req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            $this->app->stations->toggle((int) $station['id'], $req->intParam('module'), (bool) ($req->json()['enabled'] ?? false), $this->app->clock->worldNowMs($world));
            return Response::json(['ok' => true]);
        });
        $r->add('DELETE', "$api/stations/{id}/modules/{module}", function (Request $req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json($this->app->stations->demolish((int) $station['id'], $req->intParam('module'), $this->app->clock->worldNowMs($world)));
        });
        $r->add('POST', "$api/stations/{id}/tier", fn (Request $req) => $this->idempotent($req, 'stations.tier', function () use ($req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json(['order' => $this->app->stations->upgradeTier((int) $station['id'], $req->json()['payer'] ?? null, $this->app->clock->worldNowMs($world))], 201);
        }));
        $r->add('DELETE', "$api/stations/{id}/orders/{order}", function (Request $req) {
            [$station, $world] = $this->ownStation($req->intParam('id'));
            return Response::json($this->app->stations->cancel((int) $station['id'], $req->intParam('order'), $this->app->clock->worldNowMs($world)));
        });

        // ---------------- Kolonie aufgeben (prüft Heimatplanetenschutz)
        $r->add('POST', "$api/colonies/{id}/rename", function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            return Response::json(['name' => $this->app->colonies->rename((int) $row['id'], (string) ($req->json()['name'] ?? ''))]);
        });
        $r->add('POST', "$api/colonies/{id}/towns/{slot}/rename", function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            $this->app->colonies->renameTown((int) $row['id'], $req->intParam('slot'), (string) ($req->json()['name'] ?? ''));
            return Response::json(['towns' => $this->app->colonies->towns($row)]);
        });
        $r->add('POST', "$api/colonies/{id}/abandon", function (Request $req) {
            $row = $this->ownColony($req->intParam('id'));
            $this->app->ownership->abandon((int) $row['id']);
            return Response::json(['ok' => true]);
        });

        // ---------------- Nachrichten
        $r->add('GET', "$api/worlds/{id}/notifications", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            $after = max(0, (int) ($req->query['after'] ?? 0));
            $limit = max(1, min(100, (int) ($req->query['limit'] ?? 50)));
            $rows = $this->app->db->fetchAll(
                'SELECT id, category, title, body, data_json, game_time_ms, read_at FROM notifications WHERE empire_id = ? AND id > ? ORDER BY id DESC LIMIT ?',
                [(int) $empire['id'], $after, $limit],
            );
            $unread = (int) $this->app->db->fetchValue('SELECT COUNT(*) FROM notifications WHERE empire_id = ? AND read_at IS NULL', [(int) $empire['id']]);
            return Response::json([
                'notifications' => array_map(static fn ($n) => [
                    'id' => (int) $n['id'], 'category' => $n['category'], 'title' => $n['title'], 'body' => $n['body'],
                    'data' => json_decode((string) $n['data_json'], true), 'game_time_ms' => (int) $n['game_time_ms'], 'read' => $n['read_at'] !== null,
                ], $rows),
                'unread' => $unread,
                'pagination' => ['after' => $after, 'limit' => $limit],
            ]);
        });
        $r->add('POST', "$api/worlds/{id}/notifications/read", function (Request $req) {
            [$world, $empire] = $this->worldAndEmpire($req);
            $this->app->db->transaction(fn ($db) => $db->execute('UPDATE notifications SET read_at = ? WHERE empire_id = ? AND read_at IS NULL', [$this->app->clock->worldNowMs($world), (int) $empire['id']]));
            return Response::json(['ok' => true]);
        });
    }

    /** @return array<string, mixed>|null */
    private function publicUser(): ?array
    {
        try {
            $u = $this->user();
            return ['id' => (int) $u['id'], 'username' => $u['username'], 'local' => (int) $u['is_local_default'] === 1];
        } catch (GameException) {
            return null;
        }
    }

    /**
     * @param array<string, mixed> $world
     * @return array<string, mixed>
     */
    private function worldPayload(array $world): array
    {
        $empire = $this->app->worlds->playerEmpire((int) $world['id'], $this->userId());
        $colonies = array_map(static fn ($c) => [
            'id' => (int) $c['id'], 'name' => $c['name'], 'coord' => $c['coord'], 'is_homeworld' => (int) $c['is_homeworld'] === 1,
            'development_stage' => (int) $c['development_stage'], 'body_type' => $c['body_type'],
        ], $this->app->db->fetchAll(
            'SELECT c.*, b.coord, b.body_type FROM colonies c JOIN celestial_bodies b ON b.id = c.body_id WHERE c.empire_id = ? ORDER BY c.is_homeworld DESC, c.id',
            [(int) $empire['id']],
        ));
        $credits = $this->app->ledger->stocks('empire', (int) $empire['id'])['credits'] ?? 0;
        $homeCoord = $empire['homeworld_body_id'] !== null
            ? $this->app->db->fetchValue('SELECT coord FROM celestial_bodies WHERE id = ?', [(int) $empire['homeworld_body_id']])
            : null;
        return [
            'id' => (int) $world['id'],
            'name' => $world['name'],
            'status' => $world['status'],
            'seed' => (int) $world['seed'],
            'generator_version' => (int) $world['generator_version'],
            'speed' => (int) $world['speed'],
            'ai_difficulty' => $world['ai_difficulty'],
            'dev_mode' => (int) $world['dev_mode'] === 1,
            'time' => $this->timeInfo($world),
            'empire' => [
                'id' => (int) $empire['id'],
                'name' => $empire['name'],
                'species_id' => $empire['species_id'],
                'color_primary' => $empire['color_primary'],
                'color_secondary' => $empire['color_secondary'],
                'flag' => json_decode((string) $empire['flag_json'], true),
                'homeworld_coord' => $homeCoord,
                'credits' => Units::toUnits((int) $credits),
            ],
            'colonies' => $colonies,
        ];
    }

    /** @return array<string, mixed> */
    private function meta(): array
    {
        $c = $this->app->content;
        $species = [];
        foreach ($c->species() as $id => $s) {
            $species[$id] = $s + ['id' => $id];
        }
        $buildings = [];
        foreach ($c->buildings() as $id => $b) {
            $buildings[$id] = ['id' => $id, 'name' => $b['name'], 'category' => $b['category'], 'description' => $b['description'], 'asset' => $b['asset'] ?? $id, 'max_level' => (int) $b['max_level']];
        }
        $ships = [];
        foreach ($c->ships() as $id => $s) {
            $ships[$id] = ['id' => $id, 'name' => $s['name'], 'class' => $s['class'], 'role' => $s['role'], 'visual' => $s['visual']];
        }
        return [
            'version' => App::VERSION,
            'content_versions' => $c->versions(),
            'resources' => $c->resources(),
            'species' => $species,
            'buildings' => $buildings,
            'ships' => $ships,
            'speeds' => $c->balance('speeds'),
            'ai_difficulties' => WorldService::AI_DIFFICULTIES,
            'flag_symbols' => WorldService::FLAG_SYMBOLS,
            'flag_patterns' => WorldService::FLAG_PATTERNS,
            'development_stages' => $this->app->development->names(),
            'homeworld_min_habitability' => $c->balance('homeworld_min_habitability'),
            'homeworld_min_fields' => $c->balance('homeworld_min_fields'),
            'galaxy_count' => $this->app->universe->galaxyCount(),
            'sector_grid' => $this->app->universe->grid(),
            'dev_mode' => App::flag($this->app->env['DEV_MODE'] ?? false),
        ];
    }
}
