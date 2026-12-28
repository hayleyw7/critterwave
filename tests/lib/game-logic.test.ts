import { describe, expect, it } from "vitest";
import { FOES } from "../../src/data/foes-data.js";
import { COLOR_THEME_IDS } from "../../src/lib/color-themes.js";
import {
  applyPlayerHealRoll,
  applyHypeGain,
  hypeAfterTakingHit,
  applyPlayerStatsForWave,
  buildFoeOrder,
  CAMPAIGN_WAVE_COUNT,
  canFleeWave,
  clampBattleLevel,
  clampHype,
  DEFEAT_VERBS,
  effectiveAttack,
  foeColorConflictsWithHero,
  foeDifficultyOffset,
  foeLevelForTemplate,
  foeStatScore,
  foesForHero,
  formatFoeInText,
  formatHypeLabel,
  formatSetupBlockerMessage,
  getSetupBlockers,
  healHpAfterWaveVictory,
  heroLabelFromFoeName,
  HERO_NAME_MAX_LENGTH,
  hypeAttackBonus,
  HYPE_ATTACK_PER_LEVEL,
  hypeHeadroom,
  hypeAfterCounterHit,
  HYPE_MAX,
  isLevelBandFinale,
  LEVEL_COUNT,
  advanceFoeQueueAfterFlee,
  advanceFoeQueueAfterVictory,
  buildInitialFoeQueue,
  buildQueueCycleFromWave,
  makeFoeForWave,
  makeFoeFromTemplate,
  nextDefeatVerb,
  normalizeHeroName,
  pickFoeFromOrder,
  pickFoeTemplateIndex,
  playerLevelForWave,
  playerStatsForLevel,
  playerStatsForWave,
  refreshWaveFoeFromTemplate,
  WAVES_PER_LEVEL,
  xpProgressForDisplay,
  xpProgressForWave,
  xpPercentForDisplay,
  xpPercentForWave,
  xpTargetLabelForWave,
  xpValueTextForWave,
  randomDamage,
  randomHeal,
  restoreFoeOrder,
  scaleFoeAttack,
  scaleFoeHp,
  shuffleArray,
  waveVictoryHealGain,
  WAVE_VICTORY_HEAL_RATIO,
} from "../../src/lib/game-logic.js";

const SAMPLE_FOES = [
  { id: "a", name: "Angry Ant", emoji: "🐜", baseHp: 8, baseAtk: 2 },
  { id: "b", name: "Baleful Bear", emoji: "🐻", baseHp: 14, baseAtk: 4 },
  { id: "c", name: "Conniving Cat", emoji: "🐱", baseHp: 10, baseAtk: 3 },
] as const;

describe("heroLabelFromFoeName", () => {
  it("uses the noun half of alliterative names", () => {
    expect(heroLabelFromFoeName("Rabid Rabbit")).toBe("Rabbit");
    expect(heroLabelFromFoeName("Skrill Skrimp")).toBe("Skrimp");
  });

  it("falls back to the only word when needed", () => {
    expect(heroLabelFromFoeName("Solo")).toBe("Solo");
  });
});

describe("foesForHero", () => {
  it("excludes the hero emoji from the roster", () => {
    const roster = foesForHero(SAMPLE_FOES, "🐱");
    expect(roster).toHaveLength(2);
    expect(roster.every((f) => f.emoji !== "🐱")).toBe(true);
  });

  it("returns a full copy when hero emoji is not in roster", () => {
    expect(foesForHero(SAMPLE_FOES, "🦄")).toHaveLength(3);
  });
});

describe("shuffleArray", () => {
  it("is deterministic with a seeded random", () => {
    const makeSeededRandom = () => {
      const values = [0.9, 0.1, 0.5];
      let i = 0;
      return () => values[i++ % values.length]!;
    };
    expect(shuffleArray(["a", "b", "c"], makeSeededRandom())).toEqual(
      shuffleArray(["a", "b", "c"], makeSeededRandom())
    );
  });

  it("preserves all items", () => {
    const shuffled = shuffleArray([1, 2, 3, 4], () => 0.25);
    expect(shuffled.sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("buildFoeOrder", () => {
  it("never includes the hero emoji", () => {
    const order = buildFoeOrder(SAMPLE_FOES, "🐻", () => 0.5);
    expect(order.some((f) => f.emoji === "🐻")).toBe(false);
  });
});

describe("restoreFoeOrder", () => {
  it("restores a valid saved order", () => {
    const hero = "🐱";
    const expected = foesForHero(SAMPLE_FOES, hero);
    const ids = [...expected].reverse().map((f) => f.id);
    const restored = restoreFoeOrder(ids, hero, SAMPLE_FOES, () => 0);
    expect(restored.map((f) => f.id)).toEqual(ids);
  });

  it("rebuilds when ids are missing or invalid", () => {
    const hero = "🐱";
    const rebuilt = restoreFoeOrder(["nope"], hero, SAMPLE_FOES, () => 0);
    expect(rebuilt).toHaveLength(foesForHero(SAMPLE_FOES, hero).length);
  });

  it("rebuilds when saved order includes hero emoji foe", () => {
    const hero = "🐱";
    const badIds = ["a", "c", "c"];
    const rebuilt = restoreFoeOrder(badIds, hero, SAMPLE_FOES, () => 0);
    expect(rebuilt).toHaveLength(2);
  });
});

describe("level progression", () => {
  it("maps waves to player levels 1-10", () => {
    expect(playerLevelForWave(1)).toBe(1);
    expect(playerLevelForWave(3)).toBe(1);
    expect(playerLevelForWave(4)).toBe(2);
    expect(playerLevelForWave(7)).toBe(3);
    expect(playerLevelForWave(30)).toBe(10);
  });

  it("clamps battle levels to the campaign cap", () => {
    expect(clampBattleLevel(0)).toBe(1);
    expect(clampBattleLevel(1)).toBe(1);
    expect(clampBattleLevel(LEVEL_COUNT)).toBe(LEVEL_COUNT);
    expect(clampBattleLevel(99)).toBe(LEVEL_COUNT);
    expect(foeLevelForTemplate(SAMPLE_FOES[1]!, 500)).toBe(LEVEL_COUNT);
  });

  it("scales player stats by level", () => {
    expect(playerStatsForLevel(1)).toEqual({
      level: 1,
      maxHp: 20,
      attack: 5,
      healMin: 1,
      healMax: 7,
    });
    expect(playerStatsForLevel(5).maxHp).toBe(32);
    expect(playerStatsForLevel(10).attack).toBe(14);
    expect(playerStatsForLevel(10).healMin).toBe(8);
    expect(playerStatsForLevel(10).healMax).toBe(12);
  });

  it("keeps early healing unchanged and narrows the roll through level 10", () => {
    const ranges = [
      [1, 7], [1, 8], [1, 9], [2, 9], [3, 9],
      [4, 9], [5, 9], [6, 10], [7, 11], [8, 12],
    ];
    for (const [index, [min, max]] of ranges.entries()) {
      const level = index + 1;
      const stats = playerStatsForLevel(level);
      expect([stats.healMin, stats.healMax]).toEqual([min, max]);
      for (let wave = index * WAVES_PER_LEVEL + 1; wave <= level * WAVES_PER_LEVEL; wave++) {
        const waveStats = playerStatsForWave(wave);
        expect([waveStats.healMin, waveStats.healMax]).toEqual([min, max]);
      }
      // One deterministic sample inside every dice bucket verifies both
      // endpoints and that intermediate rolls are all reachable.
      const span = max! - min! + 1;
      for (let i = 0; i < span; i++) {
        const random = () => (i + 0.5) / span;
        const rolled = min! + i;
        expect(randomHeal(min!, max!, random)).toBe(rolled);
        expect(applyPlayerHealRoll(1, stats.maxHp, min!, max!, random))
          .toEqual({ rolled, hp: 1 + rolled, gained: rolled });
        expect(applyPlayerHealRoll(stats.maxHp - 1, stats.maxHp, min!, max!, random))
          .toEqual({ rolled, hp: stats.maxHp, gained: 1 });
      }
    }
  });

  it("derives wave stats from the wave band", () => {
    expect(playerStatsForWave(1)).toEqual(playerStatsForLevel(1));
    expect(playerStatsForWave(5).level).toBe(2);
    expect(playerStatsForWave(5).maxHp).toBe(23);
  });

  it("tracks xp progress within each 3-wave band", () => {
    expect(WAVES_PER_LEVEL).toBe(3);
    expect(xpProgressForWave(1)).toEqual({ current: 0, max: 3 });
    expect(xpPercentForWave(1)).toBe(0);
    expect(xpProgressForWave(3)).toEqual({ current: 2, max: 3 });
    expect(xpPercentForWave(3)).toBe(67);
    expect(xpProgressForWave(4)).toEqual({ current: 0, max: 3 });
    expect(xpPercentForWave(4)).toBe(0);
    expect(xpProgressForWave(6)).toEqual({ current: 2, max: 3 });
    expect(xpPercentForWave(6)).toBe(67);
    expect(xpPercentForWave(30)).toBe(67);
  });

  it("shows a full xp bar on the campaign victory screen", () => {
    expect(xpPercentForDisplay(30, "victory")).toBe(100);
    expect(xpProgressForDisplay(30, "victory")).toEqual({ current: 3, max: 3 });
    expect(xpPercentForDisplay(30, "combat")).toBe(100);
  });

  it.each(Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1))(
    "shows the next-level target or MAX for all three waves at level %i",
    level => {
      for (let offset = 0; offset < WAVES_PER_LEVEL; offset++) {
        const wave = (level - 1) * WAVES_PER_LEVEL + offset + 1;
        const maxed = level === LEVEL_COUNT;
        expect(xpTargetLabelForWave(wave)).toBe(maxed ? "MAX" : `LV ${level + 1}`);
        const progress = xpProgressForDisplay(wave, "combat");
        expect(progress).toEqual({ current: maxed ? WAVES_PER_LEVEL : offset, max: WAVES_PER_LEVEL });
        expect(xpValueTextForWave(wave, progress.current, progress.max)).toBe(
          maxed ? "Maximum level 10 reached" : `${offset} of 3 waves cleared toward level ${level + 1}`
        );
      }
    }
  );

  it("keeps the level target at the full-bar transition", () => {
    expect(xpTargetLabelForWave(27)).toBe("LV 10");
    expect(xpValueTextForWave(27, 3, 3)).toBe("3 of 3 waves cleared toward level 10");
    expect(xpTargetLabelForWave(28)).toBe("MAX");
    expect(xpProgressForDisplay(28, "gameover")).toEqual({ current: 3, max: 3 });
  });

  it("flags level-band finales before the campaign ends", () => {
    expect(isLevelBandFinale(3)).toBe(true);
    expect(isLevelBandFinale(6)).toBe(true);
    expect(isLevelBandFinale(2)).toBe(false);
    expect(isLevelBandFinale(4)).toBe(false);
    expect(isLevelBandFinale(CAMPAIGN_WAVE_COUNT)).toBe(false);
  });

  it("applies wave stats with heal-to-max and level-up hp bumps", () => {
    expect(
      applyPlayerStatsForWave(1, { hp: 5, maxHp: 20 }, { healToMax: true })
    ).toEqual({ hp: 20, maxHp: 20, attack: 5, level: 1 });

    const leveled = applyPlayerStatsForWave(4, { hp: 18, maxHp: 20 }, {
      grantMaxHpIncrease: true,
    });
    expect(leveled.maxHp).toBe(23);
    expect(leveled.hp).toBe(21);
    expect(leveled.level).toBe(2);
  });

  it("scores roster toughness and maps difficulty offsets", () => {
    const easy = SAMPLE_FOES[0]!;
    const mid = SAMPLE_FOES[2]!;
    const hard = SAMPLE_FOES[1]!;
    expect(foeStatScore(easy)).toBe(12);
    expect(foeDifficultyOffset(easy)).toBe(-1);
    expect(foeDifficultyOffset(mid)).toBe(0);
    expect(foeDifficultyOffset(hard)).toBe(1);
  });

  it("offsets foe level from roster toughness", () => {
    const easy = SAMPLE_FOES[0]!;
    const hard = SAMPLE_FOES[1]!;
    expect(foeLevelForTemplate(easy, 2)).toBe(1);
    expect(foeLevelForTemplate(hard, 2)).toBe(2);
    expect(foeLevelForTemplate(easy, 7)).toBe(2);
    expect(foeLevelForTemplate(hard, 7)).toBe(4);
  });

  it("scales early foes proportionally with player level", () => {
    const hard = SAMPLE_FOES[1]!;
    const wave5 = makeFoeFromTemplate(hard, 2);
    const wave15 = makeFoeFromTemplate(hard, 5);
    expect(wave5.level).toBe(2);
    expect(wave15.level).toBe(3);
    expect(wave15.hp).toBeGreaterThan(wave5.hp);
    expect(wave15.attack).toBeGreaterThan(wave5.attack);
  });

  it("builds foes from wave order", () => {
    const order = foesForHero(SAMPLE_FOES, "🐱");
    const wave1 = makeFoeForWave(order, 1);
    const wave2 = makeFoeForWave(order, 2);
    expect(wave1.id).toBe(pickFoeFromOrder(order, 1).id);
    expect(wave2.id).toBe(pickFoeFromOrder(order, 2).id);
    expect(wave1.level).toBeGreaterThanOrEqual(1);
  });

  it("permanently removes skipped foes and never cycles an exhausted queue", () => {
    const order = foesForHero(SAMPLE_FOES, "🐱");
    const ids = buildInitialFoeQueue(order);
    const fled = advanceFoeQueueAfterFlee(ids, [], ids[0]!, order, 1);
    expect(fled.queue).toEqual([ids[1]]);
    expect(fled.deferred).toEqual([ids[0]]);
    const won = advanceFoeQueueAfterVictory(fled.queue, fled.deferred, order, 2);
    expect(won.queue).toEqual([]);
    expect(won.deferred).toEqual([ids[0]]);
  });

  it("supports 70 permanent skips and 30 wins without encountering any foe twice", () => {
    const order = buildFoeOrder(FOES, FOES[0]!.emoji, () => 0.5);
    expect(order).toHaveLength(100);
    let queue = buildInitialFoeQueue(order);
    let skipped: string[] = [];
    const encountered = new Set<string>();
    expect(CAMPAIGN_WAVE_COUNT).toBe(30);
    for (let i = 0; i < 70; i++) {
      expect(canFleeWave(1, CAMPAIGN_WAVE_COUNT, queue.length)).toBe(true);
      expect(encountered.has(queue[0]!)).toBe(false);
      encountered.add(queue[0]!);
      const next = advanceFoeQueueAfterFlee(queue, skipped, queue[0]!, order, 1);
      queue = next.queue;
      skipped = next.deferred;
    }
    expect(canFleeWave(1, CAMPAIGN_WAVE_COUNT, queue.length)).toBe(false);
    for (let wave = 1; wave <= CAMPAIGN_WAVE_COUNT; wave++) {
      expect(encountered.has(queue[0]!)).toBe(false);
      encountered.add(queue[0]!);
      expect(canFleeWave(wave, CAMPAIGN_WAVE_COUNT, queue.length)).toBe(false);
      queue = advanceFoeQueueAfterVictory(queue, skipped, order, wave + 1).queue;
    }
    expect(queue).toEqual([]);
    expect(encountered.size).toBe(100);
    expect(skipped).toHaveLength(70);
  });

  it("chooses different 30-foe sequences from different shuffles", () => {
    const orderA = buildFoeOrder(FOES, FOES[0]!.emoji, () => 0.15).slice(0, 30);
    const orderB = buildFoeOrder(FOES, FOES[0]!.emoji, () => 0.83).slice(0, 30);
    expect(new Set(orderA.map(f => f.id)).size).toBe(30);
    expect(new Set(orderB.map(f => f.id)).size).toBe(30);
    expect(orderA.map(f => f.id)).not.toEqual(orderB.map(f => f.id));
  });

  it("refreshes foe stats without overhealing", () => {
    const hard = SAMPLE_FOES[1]!;
    const refreshed = refreshWaveFoeFromTemplate(99, hard, 5);
    expect(refreshed.hp).toBeLessThanOrEqual(refreshed.maxHp);
    expect(refreshed.attack).toBe(makeFoeFromTemplate(hard, 5).attack);
  });
  it("restores a fraction of missing hp after wave wins", () => {
    expect(WAVE_VICTORY_HEAL_RATIO).toBe(0.3);
    expect(waveVictoryHealGain(20, 20)).toBe(0);
    expect(waveVictoryHealGain(8, 20)).toBe(6);
    expect(healHpAfterWaveVictory(8, 20)).toBe(14);
    expect(healHpAfterWaveVictory(14, 20)).toBe(20);
  });
});

describe("wave scaling", () => {
  it("lightly softens low-level foe hp", () => {
    expect(scaleFoeHp(10, 1)).toBe(10);
    expect(scaleFoeAttack(3, 1)).toBe(3);
  });

  it("softens level-2 foe hp slightly", () => {
    expect(scaleFoeHp(10, 2)).toBe(12);
    expect(scaleFoeAttack(3, 2)).toBe(4);
  });

  it("scales hp and attack by foe level", () => {
    expect(scaleFoeHp(10, 3)).toBe(16);
    expect(scaleFoeAttack(3, 3)).toBe(5);
  });

  it("never drops scaled stats below minimums", () => {
    expect(scaleFoeHp(4, 1)).toBe(4);
    expect(scaleFoeAttack(1, 1)).toBe(1);
  });

  it("builds wave foes from order with levels", () => {
    const hard = SAMPLE_FOES[1]!;
    const wave1 = makeFoeFromTemplate(hard, 1);
    const wave21 = makeFoeFromTemplate(hard, 21);
    expect(wave21.level).toBeGreaterThan(wave1.level);
    expect(wave21.hp).toBeGreaterThan(wave1.hp);
    expect(wave21.attack).toBeGreaterThan(wave1.attack);
  });

  it("cycles templates when waves exceed roster size", () => {
    const order = foesForHero(SAMPLE_FOES, "🐜");
    const waves = [1, 2, 3, 4].map((w) => pickFoeFromOrder(order, w).id);
    expect(waves[2]).toBe(waves[0]);
    expect(waves[3]).toBe(waves[1]);
  });

  it("throws when foe order is empty", () => {
    expect(() => pickFoeTemplateIndex(1, 0)).toThrow(/empty/i);
  });
});

describe("normalizeHeroName", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeHeroName("  Spaced   Out  ")).toBe("Spaced Out");
  });

  it("truncates to max length", () => {
    const long = "a".repeat(HERO_NAME_MAX_LENGTH + 10);
    expect(normalizeHeroName(long)).toHaveLength(HERO_NAME_MAX_LENGTH);
  });

  it("returns empty for blank input", () => {
    expect(normalizeHeroName("   ")).toBe("");
  });

  it("strips angle brackets from names", () => {
    expect(normalizeHeroName("<Pat>")).toBe("Pat");
    expect(normalizeHeroName("<>")).toBe("");
  });
});

describe("setup blockers", () => {
  it("blocks when critter or name missing", () => {
    expect(getSetupBlockers(null, "")).toEqual([
      "pick a critter",
      "enter your name",
    ]);
    expect(getSetupBlockers("🐱", "")).toEqual(["enter your name"]);
    expect(getSetupBlockers(null, "Pat")).toEqual(["pick a critter"]);
  });

  it("allows fight when ready", () => {
    expect(getSetupBlockers("🐱", "Pat")).toEqual([]);
  });

  it("formats blocker messages", () => {
    expect(formatSetupBlockerMessage([])).toBe("");
    expect(formatSetupBlockerMessage(["enter your name"])).toBe(
      "To fight, enter your name."
    );
    expect(
      formatSetupBlockerMessage(["pick a critter", "enter your name"])
    ).toBe("To fight, pick a critter and enter your name.");
  });
});

describe("foe color conflicts", () => {
  it("conflicts when hero and foe use the same theme", () => {
    expect(foeColorConflictsWithHero("green", "green")).toBe(true);
    expect(foeColorConflictsWithHero("green", "amber")).toBe(false);
    expect(foeColorConflictsWithHero("rose", "rose")).toBe(true);
    expect(foeColorConflictsWithHero("sky", "amber")).toBe(false);
  });

  it("matches across every hero and foe theme pair", () => {
    for (const hero of COLOR_THEME_IDS) {
      for (const foe of COLOR_THEME_IDS) {
        expect(foeColorConflictsWithHero(hero, foe)).toBe(hero === foe);
      }
    }
  });
});

describe("formatFoeInText", () => {
  it("substitutes foe name placeholders", () => {
    expect(formatFoeInText("{foe} boos loudly.", "Rotten Roach")).toBe(
      "Rotten Roach boos loudly."
    );
    expect(formatFoeInText("{foe} and {foe}", "X")).toBe("X and X");
  });
});

describe("defeat verbs", () => {
  it("uses beat not the old best typo", () => {
    expect(DEFEAT_VERBS).toContain("beat");
    expect(DEFEAT_VERBS).not.toContain("best");
    expect(DEFEAT_VERBS).not.toContain("bested");
  });

  it("cycles through verbs", () => {
    let index = 0;
    const first = nextDefeatVerb(index);
    expect(first.verb).toBe(DEFEAT_VERBS[0]);
    const second = nextDefeatVerb(first.nextIndex);
    expect(second.verb).toBe(DEFEAT_VERBS[1]);
  });

  it("wraps at end of list", () => {
    const wrapped = nextDefeatVerb(DEFEAT_VERBS.length);
    expect(wrapped.verb).toBe(DEFEAT_VERBS[0]);
  });
});

describe("combat math", () => {
  it("rolls damage between 1 and max inclusive", () => {
    expect(randomDamage(5, () => 0)).toBe(1);
    expect(randomDamage(5, () => 0.99)).toBe(5);
  });

  it("rolls heal between the level min and max inclusive", () => {
    expect(randomHeal(1, 3, () => 0)).toBe(1);
    expect(randomHeal(1, 3, () => 0.99)).toBe(3);
    expect(randomHeal(8, 12, () => 0)).toBe(8);
    expect(randomHeal(8, 12, () => 0.999999)).toBe(12);
    expect(() => randomHeal(0, 12, () => 0)).toThrow(/min/i);
    expect(() => randomHeal(12, 8, () => 0)).toThrow(/min/i);
  });

  it("player heal roll uses heal dice and caps at max hp", () => {
    expect(applyPlayerHealRoll(20, 20, 1, 5, () => 0)).toEqual({
      rolled: 1,
      hp: 20,
      gained: 0,
    });
    expect(applyPlayerHealRoll(8, 20, 1, 5, () => 0)).toEqual({
      rolled: 1,
      hp: 9,
      gained: 1,
    });
    expect(applyPlayerHealRoll(8, 20, 1, 5, () => 0.99)).toEqual({
      rolled: 5,
      hp: 13,
      gained: 5,
    });
    expect(applyPlayerHealRoll(18, 20, 1, 5, () => 0.99)).toEqual({
      rolled: 5,
      hp: 20,
      gained: 2,
    });
  });

  it("loses one hype per hit taken when damage is dealt", () => {
    expect(hypeAfterTakingHit(3, 4)).toBe(2);
    expect(hypeAfterTakingHit(0, 2)).toBe(0);
    expect(hypeAfterTakingHit(5, 0)).toBe(5);
  });

  it("rejects invalid damage max", () => {
    expect(() => randomDamage(0, () => 0.5)).toThrow(/at least 1/i);
  });

  it("adds hype to attack", () => {
    expect(HYPE_ATTACK_PER_LEVEL).toBe(1);
    expect(hypeAttackBonus(0)).toBe(0);
    expect(hypeAttackBonus(2)).toBe(2);
    expect(hypeAttackBonus(-1)).toBe(0);
    expect(effectiveAttack(5, 2)).toBe(7);
    expect(effectiveAttack(14, 5)).toBe(19);
  });

  it("clamps hype to max", () => {
    expect(clampHype(6)).toBe(HYPE_MAX);
    expect(clampHype(-1)).toBe(0);
    expect(applyHypeGain(4, 2)).toBe(HYPE_MAX);
    expect(hypeHeadroom(HYPE_MAX)).toBe(0);
    expect(hypeHeadroom(3)).toBe(2);
    expect(formatHypeLabel(3)).toBe("HYPE 3/5");
    expect(formatHypeLabel(7)).toBe("HYPE 5/5");
  });

  it("counter hits strip hype without heal granting hype", () => {
    expect(hypeAfterCounterHit(0, true)).toBe(0);
    expect(hypeAfterCounterHit(0, false)).toBe(0);
    expect(hypeAfterCounterHit(3, true)).toBe(2);
    expect(hypeAfterCounterHit(4, true)).toBe(3);
    expect(hypeAfterCounterHit(2, true, 0)).toBe(2);
    expect(hypeAfterCounterHit(3, true, 4)).toBe(2);
    expect(hypeAfterCounterHit(5, true, 2)).toBe(4);
  });
});

describe("canFleeWave", () => {
  it("blocks fleeing on the final wave", () => {
    expect(canFleeWave(CAMPAIGN_WAVE_COUNT)).toBe(false);
    expect(canFleeWave(CAMPAIGN_WAVE_COUNT - 1)).toBe(true);
  });
});

describe("production roster smoke", () => {
  it("builds a full foe order for default hero", () => {
    const order = buildFoeOrder(FOES, "🐱", () => 0.5);
    expect(order.length).toBe(FOES.length - 1);
  });
});
