<?php

declare(strict_types=1);

namespace Aeternis\Tests\Unit;

use Aeternis\Domain\Colony\Development;
use Aeternis\GameEngine\Content;
use PHPUnit\Framework\TestCase;

final class DevelopmentTest extends TestCase
{
    private Development $dev;

    protected function setUp(): void
    {
        $this->dev = new Development(new Content(dirname(__DIR__, 2) . '/config'));
    }

    public function testStagesFollowConfiguredThresholds(): void
    {
        self::assertSame(1, $this->dev->stage(5));
        self::assertSame(2, $this->dev->stage(10));
        self::assertSame(4, $this->dev->stage(79));
        self::assertSame(8, $this->dev->stage(999));
        self::assertSame(8, $this->dev->maxStage());
    }

    public function testValueGrowsContinuouslyWithEveryLevel(): void
    {
        $prev = 0.0;
        for ($levels = 0; $levels <= 320; $levels++) {
            $v = $this->dev->value($levels);
            self::assertGreaterThanOrEqual($prev, $v, "Rückschritt bei $levels Stufen");
            self::assertSame($this->dev->stage($levels), (int) floor($v), "Wert passt nicht zur Stufe bei $levels");
            $prev = $v;
        }
        self::assertEqualsWithDelta(1.5, $this->dev->value(5), 1e-9);
        self::assertSame(8.0, $this->dev->value(400));
    }

    public function testDescribeContainsNextMilestone(): void
    {
        $d = $this->dev->describe(5);
        self::assertSame(1, $d['stage']);
        self::assertSame(2, $d['next_stage']);
        self::assertSame(10, $d['next_stage_levels']);
        self::assertNotSame('', $d['name']);
        self::assertNull($this->dev->describe(300)['next_stage']);
    }
}
