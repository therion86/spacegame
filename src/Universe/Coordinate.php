<?php

declare(strict_types=1);

namespace Aeternis\Universe;

/**
 * Stabile hierarchische Objektkoordinate:
 *   G-001 / SEC-0042 / SYS-0003 / P-03 / M-01
 * galaxy 1-basiert, sector 0-basiert (y * grid + x), system 1-basiert,
 * planet 1-basiert (0 = Systemebene), moon 1-basiert (0 = kein Mond).
 */
final class Coordinate
{
    public function __construct(
        public readonly int $galaxy,
        public readonly ?int $sector = null,
        public readonly ?int $system = null,
        public readonly ?int $planet = null,
        public readonly ?int $moon = null,
    ) {
        if ($galaxy < 1 || $galaxy > 999) {
            throw new \InvalidArgumentException('Galaxie außerhalb des gültigen Bereichs');
        }
        if ($sector !== null && ($sector < 0 || $sector > 9999)) {
            throw new \InvalidArgumentException('Sektor außerhalb des gültigen Bereichs');
        }
        if ($system !== null && ($system < 1 || $system > 9999)) {
            throw new \InvalidArgumentException('System außerhalb des gültigen Bereichs');
        }
        if ($planet !== null && ($planet < 1 || $planet > 99)) {
            throw new \InvalidArgumentException('Planet außerhalb des gültigen Bereichs');
        }
        if ($moon !== null && ($moon < 1 || $moon > 99)) {
            throw new \InvalidArgumentException('Mond außerhalb des gültigen Bereichs');
        }
    }

    public static function parse(string $coord): self
    {
        $coord = strtoupper(trim(str_replace(' ', '', $coord)));
        if (!preg_match('#^G-(\d{3})(?:/SEC-(\d{4})(?:/SYS-(\d{4})(?:/P-(\d{2})(?:/M-(\d{2}))?)?)?)?$#', $coord, $m)) {
            throw new \InvalidArgumentException('Ungültige Koordinate: ' . $coord);
        }
        return new self(
            (int) $m[1],
            isset($m[2]) ? (int) $m[2] : null,
            isset($m[3]) ? (int) $m[3] : null,
            isset($m[4]) ? (int) $m[4] : null,
            isset($m[5]) ? (int) $m[5] : null,
        );
    }

    public function __toString(): string
    {
        $s = sprintf('G-%03d', $this->galaxy);
        if ($this->sector !== null) {
            $s .= sprintf('/SEC-%04d', $this->sector);
            if ($this->system !== null) {
                $s .= sprintf('/SYS-%04d', $this->system);
                if ($this->planet !== null) {
                    $s .= sprintf('/P-%02d', $this->planet);
                    if ($this->moon !== null) {
                        $s .= sprintf('/M-%02d', $this->moon);
                    }
                }
            }
        }
        return $s;
    }

    public function systemCoord(): self
    {
        return new self($this->galaxy, $this->sector, $this->system);
    }

    public function sectorCoord(): self
    {
        return new self($this->galaxy, $this->sector);
    }
}
