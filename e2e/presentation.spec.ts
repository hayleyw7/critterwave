import { expect, test, type Page } from "@playwright/test";
import { patchSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { clearSave, clickCombatRun, startFreshRun, STORAGE_KEY } from "./helpers/index.js";

for (const theme of ["light", "dark"] as const) {
  for (const motion of ["no-preference", "reduce"] as const) {
    test(`level-up notice follows the theme and motion preference (${theme}, ${motion})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: motion });
      await page.setViewportSize({ width: 390, height: 844 });
      await startFreshRun(page);
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.locator(`input[name="game-theme"][value="${theme}"]`).check();
      await page.getByRole("button", { name: "Close settings" }).click();
      await patchSaveSnapshot(page, { wave: 6, foe: { hp: 1 }, combatHints: { dismissedAttackHint: true } });
      await reloadAfterSavePatch(page);
      await expect(page.locator("#player-level")).toHaveText("2");
      await page.getByRole("button", { name: "Attack", exact: true }).click();
      const notice = page.locator(".level-up-pop");
      await expect(notice).toHaveText("Level 3");
      await expect(notice).toHaveCSS("color", theme === "light" ? "rgb(99, 38, 169)" : "rgb(250, 204, 21)");
      await expect(notice).toHaveCSS("animation-name", motion === "reduce" ? "none" : "level-up-hero-pop");
      expect(await notice.evaluate(el => getComputedStyle(el).textShadow)).toContain(
        theme === "light" ? "rgba(176, 107, 255, 0.9)" : "rgba(250, 204, 21, 0.95)"
      );
      await expect(notice).toHaveCount(0);
      await expect(page.locator("#player-level")).toHaveText("3");
    });
  }
}

test.describe("combat hints — button glow", () => {
  test("setup shows attack goal; attack outline until first strike", async ({ page }) => {
    await page.goto("/");
    await page.evaluate((key) => localStorage.removeItem(key), STORAGE_KEY);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Which critter are you?" })
    ).toBeVisible();
    await expect(page.locator("#setup-subtitle")).toContainText(
      /Defeat all 30 waves to win!/i
    );

    await startFreshRun(page);
    await expect(page.locator("#cmd-attack")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-attack")).toHaveClass(/cmd-hint-flash/);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, { timeout: 10_000 });
    await expect(page.locator("#cmd-attack")).toHaveAttribute("data-combat-hint", "off");
    await expect(page.locator("#cmd-attack")).not.toHaveClass(/cmd-hint-flash/);
  });

  test("heal glows at low hp but not dance on same fight", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-heal-teach")).toBeVisible();
    await expect(page.locator("#cmd-heal-teach")).toContainText(
      /Restore HP — foe will hit back\./i
    );
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "off");
    await expect(page.locator("#cmd-heal-teach")).toBeHidden();
  });

  test("run teach popup survives the attack click that triggers lethal hint", async ({
    page,
  }) => {
    await startFreshRun(page);
    const foeAttackText = await page.locator("#foe-attack").textContent();
    const foeAttack = Number.parseInt(foeAttackText ?? "", 10);
    expect(Number.isFinite(foeAttack)).toBe(true);

    await patchSaveSnapshot(page, {
      player: { hp: foeAttack + 1, maxHp: 20 },
      foe: { hp: 999, maxHp: 999 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
        dismissedDanceHint: true,
      },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "off");
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/hits you for/i, {
      timeout: 10_000,
    });

    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-run-teach")).toBeVisible();
    await expect(page.locator("#cmd-run-teach")).toContainText(
      /Run away — skip this foe permanently, heal a little, and lose all HYPE\./i
    );
  });

  test("run glows at lethal hp and hides heal hint", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 1, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedDanceHint: true,
      },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-run-teach")).toBeVisible();
    await expect(page.locator("#cmd-run-teach")).toContainText(
      /Run away — skip this foe permanently, heal a little, and lose all HYPE\./i
    );
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "off");

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "off");
    await expect(page.locator("#cmd-run-teach")).toBeHidden();

    await patchSaveSnapshot(page, { player: { hp: 20, maxHp: 20 } });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "off");
  });

  test("teach popups can be temporarily closed while keeping the hint glow", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-heal")).toHaveClass(/cmd-hint-flash/);
    await expect(page.locator("#cmd-heal-teach")).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(page.locator("#cmd-heal-teach")).toBeHidden();
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-heal")).toHaveClass(/cmd-hint-flash/);
  });

  test("clicking outside a teach popup closes only the popup", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 1, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedDanceHint: true,
      },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-run")).toHaveClass(/cmd-hint-flash/);
    await expect(page.locator("#cmd-run-teach")).toBeVisible();

    await page.locator("#battle-text").click();

    await expect(page.locator("#cmd-run-teach")).toBeHidden();
    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-run")).toHaveClass(/cmd-hint-flash/);
  });

  test("heal hint stays off after heal was used this run", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "off");

    await patchSaveSnapshot(page, { player: { hp: 8, maxHp: 20 } });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "off");
  });

  test("heal hint returns when low again after run grants a free heal", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });

    await patchSaveSnapshot(page, { player: { hp: 8, maxHp: 20 } });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
  });

  test("heal hint returns when low again after topping up from a low-hp kill", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      foe: { hp: 1, maxHp: 10 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You (hit|defeat|vanquish|crush)/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text")).toContainText(/appears!/i, {
      timeout: 15_000,
    });

    await patchSaveSnapshot(page, { player: { hp: 8, maxHp: 20 } });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
  });
  test("dance glows on wave 2 at full hp until first hype after wasted heal", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 20, maxHp: 20 },
      foe: { hp: 1, maxHp: 10 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text")).toContainText(/hits you for/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await expect(async () => {
      await page.getByRole("button", { name: "Attack" }).click();
      await expect(page.locator("#battle-text")).toContainText(/You (hit|defeat|vanquish|crush)/i);
    }).toPass({ timeout: 10_000 });
    await expect(page.locator("#battle-text")).toContainText(/appears!/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-dance-teach")).toBeVisible();
    await expect(page.locator("#cmd-dance-teach")).toContainText(
      /Dance may add HYPE — makes hits stronger, for you and\/or the foe\./i
    );
    await expect(page.locator("#battle-text")).not.toContainText(
      /Dance may add HYPE — makes hits stronger, for you and\/or the foe\./i
    );
  });
});


test.describe("combat hints — dance after heal", () => {
  test("dance does not glow during heal fight", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");
  });

  test("dance glows at full hp when save restored mid-run", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 20, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
        showDanceHintThisFoe: true,
      },
    });
    await reloadAfterSavePatch(page);
    await expect(page.getByText(/Welcome back — your run was restored/i)).toBeVisible();
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-dance-teach")).toBeVisible();
    await expect(page.locator("#cmd-dance-teach")).toContainText(
      /Dance may add HYPE — makes hits stronger, for you and\/or the foe\./i
    );
    await expect(page.locator("#battle-text")).not.toContainText(
      /Dance may add HYPE — makes hits stronger, for you and\/or the foe\./i
    );
  });

  test("dance keeps glowing across mobs until first hype", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 20, maxHp: 20 },
      foe: { hp: 1, maxHp: 12 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
        showDanceHintThisFoe: true,
      },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");

    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You (hit|defeat|vanquish|crush)/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await expect(page.locator("#battle-text")).toContainText(/appears!/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
  });

  test("dance returns at the start of each new foe until used once", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 12, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
      },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await patchSaveSnapshot(page, { foe: { hp: 1, maxHp: 12 } });
    await reloadAfterSavePatch(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/appears!/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
  });

  test("run hides dance while lethal then dance returns when safe", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 1, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
      },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");

    await patchSaveSnapshot(page, { player: { hp: 20, maxHp: 20 } });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-run")).toHaveAttribute("data-combat-hint", "off");
    await patchSaveSnapshot(page, {
      combatHints: { showDanceHintThisFoe: true },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
  });
});


test.describe("combat hints — teach flashes", () => {
  test("first attack blinks foe hp bar once", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#foe-panel .hp-bar")).toHaveClass(/hp-first-attack-flash/);

    await page.waitForTimeout(1500);
    await expect(page.locator("#foe-panel .hp-bar")).not.toHaveClass(/hp-first-attack-flash/);
  });

  test("first heal blinks player hp bar once", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator(".hero-hp-wrap .hp-bar")).toHaveClass(/hp-first-heal-flash/);

    await page.waitForTimeout(1500);
    await expect(page.locator(".hero-hp-wrap .hp-bar")).not.toHaveClass(/hp-first-heal-flash/);
  });

  test("attack counter drops hype when player already had hype", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 20, maxHp: 20 },
      hypeLevel: 3,
      foe: { hp: 50, maxHp: 50 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#player-buff")).toHaveText("HYPE 3/5");
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text")).toContainText(/hits you for/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#player-buff")).toHaveText("HYPE 2/5");
  });

  test("heal does not grant hype without a dance", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#player-buff")).toHaveText("HYPE 0/5");
    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#player-buff")).toHaveText("HYPE 0/5");
  });

  test("heal with counter drops hype when player already had hype", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      hypeLevel: 3,
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#player-buff")).toHaveText("HYPE 3/5");
    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text")).toContainText(/hits you for/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#player-buff")).toHaveText("HYPE 2/5");
  });

  test("first heal does not blink player hype when counter zeros HYPE", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });

    await expect(page.locator("#player-buff")).toHaveText("HYPE 0/5");
    await expect(page.locator("#player-hype-wrap")).not.toHaveClass(/hype-first-dance-flash/);

    await page.waitForTimeout(1600);
    await expect(page.locator("#player-hype-wrap")).not.toHaveClass(/hype-first-dance-flash/);
  });
});

test.describe("combat hints — wave 12 dance fallback", () => {
  test("dance glows at wave 12 when full hp and still at 0 hype", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      wave: 12,
      hypeLevel: 0,
      player: { hp: 23, maxHp: 23 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
        showDanceHintThisFoe: true,
      },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "on");
    await expect(page.locator("#wave-banner")).toContainText("12");
  });

  test("dance does not glow at wave 11 without a post-kill arm", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      wave: 11,
      hypeLevel: 0,
      player: { hp: 23, maxHp: 23 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
      },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");
  });
});
