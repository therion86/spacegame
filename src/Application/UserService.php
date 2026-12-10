<?php

declare(strict_types=1);

namespace Aeternis\Application;

use Aeternis\Domain\GameException;
use Aeternis\Infrastructure\Database\Database;

/**
 * Benutzerkonten. Im Singleplayer-Modus wird automatisch ein lokaler Standardbenutzer
 * verwendet; Konten mit Passwort sind für den späteren Mehrspielerbetrieb bereits vorhanden.
 */
final class UserService
{
    public const LOCAL_USERNAME = 'kommandant';

    public function __construct(private readonly Database $db)
    {
    }

    /** @return array<string, mixed> */
    public function localDefault(): array
    {
        $u = $this->db->fetchOne('SELECT id, username, is_local_default FROM users WHERE is_local_default = 1 LIMIT 1');
        if ($u !== null) {
            return $u;
        }
        $this->db->transaction(function (Database $db): void {
            $db->execute('INSERT OR IGNORE INTO users (username, password_hash, is_local_default, created_at) VALUES (?, NULL, 1, ?)', [self::LOCAL_USERNAME, gmdate('c')]);
        });
        return $this->db->fetchOne('SELECT id, username, is_local_default FROM users WHERE is_local_default = 1 LIMIT 1')
            ?? throw new \RuntimeException('Lokaler Benutzer konnte nicht angelegt werden');
    }

    /** @return array<string, mixed> */
    public function register(string $username, string $password): array
    {
        $username = trim($username);
        if (!preg_match('/^[\p{L}\p{N}_.-]{3,32}$/u', $username)) {
            throw new GameException('VALIDATION', 'Benutzername: 3–32 Zeichen (Buchstaben, Ziffern, _ . -).', 422, ['field' => 'username']);
        }
        if (mb_strlen($password) < 8 || mb_strlen($password) > 200) {
            throw new GameException('VALIDATION', 'Passwort: mindestens 8 Zeichen.', 422, ['field' => 'password']);
        }
        if ($this->db->fetchValue('SELECT 1 FROM users WHERE username = ?', [$username])) {
            throw new GameException('USERNAME_TAKEN', 'Benutzername ist bereits vergeben.', 409);
        }
        $id = $this->db->transaction(fn (Database $db) => $db->insert('users', [
            'username' => $username,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'is_local_default' => 0,
            'created_at' => gmdate('c'),
        ]));
        return ['id' => $id, 'username' => $username, 'is_local_default' => 0];
    }

    /** @return array<string, mixed> */
    public function login(string $username, string $password): array
    {
        $u = $this->db->fetchOne('SELECT * FROM users WHERE username = ?', [trim($username)]);
        if ($u === null || $u['password_hash'] === null || !password_verify($password, (string) $u['password_hash'])) {
            throw new GameException('INVALID_CREDENTIALS', 'Benutzername oder Passwort falsch.', 401);
        }
        return ['id' => (int) $u['id'], 'username' => $u['username'], 'is_local_default' => (int) $u['is_local_default']];
    }

    /** @return array<string, mixed>|null */
    public function find(int $id): ?array
    {
        return $this->db->fetchOne('SELECT id, username, is_local_default FROM users WHERE id = ?', [$id]);
    }
}
