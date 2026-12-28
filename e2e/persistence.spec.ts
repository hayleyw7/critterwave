import { expect, test, type Page } from "@playwright/test";
import { clickFooterMenuButton } from "./helpers/app.js";
import { patchSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { clearSave, clickCombatRun, startFreshRun, STORAGE_KEY } from "./helpers/index.js";
import { INTRO_SEEN_KEY, LEGACY_CAMPAIGN_BACKUP_KEY } from "../src/game/storage-keys.js";

  test("new run returns to hero setup", async ({ page }) => {
    await startFreshRun(page);
    await page.evaluate((key) => {
      const save = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
      save.musicLevel = "low";
      save.sfxLevel = "off";
      save.wins = 3;
      save.runsPlayed = 4;
      localStorage.setItem(key, JSON.stringify(save));
    }, STORAGE_KEY);
    await clickFooterMenuButton(page, "New Run");
    await page.locator("#confirm-ok").click();
    await expect(
      page.getByRole("heading", { name: "Which critter are you?" })
    ).toBeVisible();
    const save = JSON.parse(
      (await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)) ?? "{}"
    ) as { musicLevel?: string; sfxLevel?: string };
    expect(save).toMatchObject({ musicLevel: "low", sfxLevel: "off", wins: 3, runsPlayed: 4 });
    await expect(page.locator("#title-screen")).toBeHidden();
    await page.reload();
    await expect(page.locator('input[name="game-music"][value="low"]')).toBeChecked();
    await expect(page.locator('input[name="game-sfx"][value="off"]')).toBeChecked();
  });

  test("new run confirm survives reload", async ({ page }) => {
    await startFreshRun(page);
    await clickFooterMenuButton(page, "New Run");
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Start a new run?" })).toBeVisible();
    await page.reload();
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Start a new run?" })).toBeVisible();
    await page.locator("#confirm-cancel").click();
    await expect(page.locator("#confirm-overlay")).toHaveClass(/hidden/);
    await expect(page.getByLabel("Combat actions")).toBeVisible();
  });

  test("new run confirm dismisses on escape and backdrop tap", async ({ page }) => {
    await startFreshRun(page);
    await clickFooterMenuButton(page, "New Run");
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm-overlay")).toHaveClass(/hidden/);
    await expect(page.getByLabel("Combat actions")).toBeVisible();

    await clickFooterMenuButton(page, "New Run");
    await page.locator("#confirm-overlay").click({
      position: { x: 8, y: 8 },
      force: true,
    });
    await expect(page.locator("#confirm-overlay")).toHaveClass(/hidden/);
  });

  test("clear data confirm dismisses on backdrop tap (mobile)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startFreshRun(page);
    await clickFooterMenuButton(page, "Clear Data");
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await page.locator("#confirm-overlay").click({
      position: { x: 12, y: 12 },
    });
    await expect(page.locator("#confirm-overlay")).toHaveClass(/hidden/);
    await expect(page.locator("#settings-overlay")).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear Data", exact: true })).toBeFocused();
  });

  for (const colorMode of ["dark", "light"] as const) {
    test(`clear data obscures the battle in ${colorMode} mode`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await startFreshRun(page);
      if (colorMode === "light") {
        await page.getByRole("button", { name: "Settings", exact: true }).click();
        await page.locator('input[name="game-theme"][value="light"]').check();
        await page.getByRole("button", { name: "Close settings" }).click();
      }
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorMode);
      await clickFooterMenuButton(page, "Clear Data");

      const overlay = page.locator("#confirm-overlay");
      await expect(overlay).toHaveClass(/confirm-danger/);
      await expect(page.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
      await expect(overlay).toHaveCSS("backdrop-filter", "none");
      const backdrop = await overlay.evaluate((node) => {
        const root = getComputedStyle(document.documentElement);
        const bounds = node.getBoundingClientRect();
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d")!;
        const actual = getComputedStyle(node).backgroundColor;
        ctx.fillStyle = actual;
        ctx.fillRect(0, 0, 1, 1);
        const alpha = ctx.getImageData(0, 0, 1, 1).data[3];
        const probe = document.createElement("span");
        probe.style.backgroundColor = root.getPropertyValue("--bg-deep");
        document.body.append(probe);
        const expected = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return { actual, expected, alpha, fullViewport: bounds.x === 0 && bounds.y === 0 &&
          bounds.width === window.innerWidth && bounds.height === window.innerHeight };
      });
      expect(backdrop).toMatchObject({ actual: backdrop.expected, alpha: 255, fullViewport: true });
    });
  }

  test("clear data confirm survives reload", async ({ page }) => {
    await startFreshRun(page);
    await clickFooterMenuButton(page, "Clear Data");
    await expect(page.locator("#confirm-overlay")).toHaveClass(/confirm-danger/);
    await expect(page.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
    await page.reload();
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
  });

  test("new run setup survives reload", async ({ page }) => {
    await startFreshRun(page);
    await clickFooterMenuButton(page, "New Run");
    await page.locator("#confirm-ok").click();
    await expect(
      page.getByRole("heading", { name: "Which critter are you?" })
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Which critter are you?" })
    ).toBeVisible();
    await expect(page.locator("#character-setup")).toBeVisible();
    await expect(page.locator(".game-shell")).toHaveClass(/setup-active/);
  });

  for (const reloadBeforeConfirm of [false, true]) {
    test(`clear data returns to the title and starts fresh${reloadBeforeConfirm ? " after restoring confirmation" : ""}`, async ({ page }) => {
      await startFreshRun(page);
      await page.evaluate(({ key, backupKey }) => {
        const save = JSON.parse(localStorage.getItem(key) ?? "{}");
        Object.assign(save, { bestWave: 12, wins: 2, runsPlayed: 4, musicLevel: "low", sfxLevel: "off" });
        localStorage.setItem(key, JSON.stringify(save));
        localStorage.setItem(backupKey, JSON.stringify(save));
      }, { key: STORAGE_KEY, backupKey: LEGACY_CAMPAIGN_BACKUP_KEY });
      await clickFooterMenuButton(page, "Clear Data");
      if (reloadBeforeConfirm) {
        await page.reload();
        await expect(page.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
      }
      await page.locator("#confirm-ok").click();
      const play = page.getByRole("button", { name: "Play", exact: true });
      await expect(play).toBeVisible();
      await expect(page.locator("#character-setup")).toBeHidden();
      await expect(page.locator("#confirm-overlay")).toBeHidden();
      const stored = await page.evaluate(({ key, introKey, backupKey }) => ({
        save: JSON.parse(localStorage.getItem(key) ?? "{}"),
        introSeen: localStorage.getItem(introKey),
        backup: localStorage.getItem(backupKey),
      }), { key: STORAGE_KEY, introKey: INTRO_SEEN_KEY, backupKey: LEGACY_CAMPAIGN_BACKUP_KEY });
      expect(stored.save).toMatchObject({ bestWave: 0, wins: 0, runsPlayed: 0, musicLevel: "low", sfxLevel: "off" });
      expect(stored.save).not.toHaveProperty("snapshot");
      expect(stored.save).not.toHaveProperty("heroName");
      expect(stored.save).not.toHaveProperty("pendingConfirm");
      expect(stored.introSeen).toBeNull();
      expect(stored.backup).toBeNull();
      await page.reload();
      await expect(play).toBeVisible();
      await play.click();
      await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeVisible();
      await expect(page.getByLabel("Name")).toHaveValue("");
      await expect(page.locator("#stat-wins")).toHaveText("0");
      await expect(page.locator("#stat-runs")).toHaveText("0");
      await expect(page.locator('input[name="game-music"][value="low"]')).toBeChecked();
      await expect(page.locator('input[name="game-sfx"][value="off"]')).toBeChecked();
    });
  }

  test("restores mid-run save after reload", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, {
      timeout: 10_000,
    });
    const waveBefore = await page.locator("#wave-banner").textContent();

    await page.reload();
    await expect(page.getByLabel("Combat actions")).toBeVisible();
    await expect(page.locator("#battle-text")).toContainText(/restored/i);
    await expect(page.locator("#wave-banner")).toHaveText(waveBefore ?? "");
  });

  test("restore keeps max hype styling without teach flash", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      hypeLevel: 5,
      foeHypeLevel: 5,
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#battle-text")).toContainText(/restored/i);
    await expect(page.locator("#player-hype-wrap")).toHaveClass(/hype-maxed/);
    await expect(page.locator("#foe-hype-wrap")).toHaveClass(/hype-maxed/);
    await expect(page.locator("#player-hype-wrap")).not.toHaveClass(/hype-maxed-flash/);
    await expect(page.locator("#foe-hype-wrap")).not.toHaveClass(/hype-maxed-flash/);
  });

test.describe("combat hints — save persistence", () => {
  test("heal teach popup survives reload", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 10, maxHp: 20 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#cmd-heal-teach")).toBeVisible();
    await expect(page.locator("#cmd-heal")).toHaveAttribute("data-combat-hint", "on");
  });

  test("hint dismissals survive reload", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#cmd-attack")).toHaveAttribute("data-combat-hint", "off");

    await page.reload();
    await expect(page.locator("#cmd-attack")).toHaveAttribute("data-combat-hint", "off");
  });

  test("heal press clears dance hint for the current foe in save", async ({ page }) => {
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

    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#cmd-dance")).toHaveAttribute("data-combat-hint", "off");
  });
});

test.describe("persistence — storage key migration", () => {
  test("converts a legacy wave-55 run to wave 17 without changing its level or losing the original", async ({ page }) => {
    await startFreshRun(page);
    const oldRaw = await page.evaluate(key => {
      sessionStorage.setItem("critterwave-skip-exit-flush", "1");
      const data = JSON.parse(localStorage.getItem(key)!);
      delete data.campaignWaves;
      data.bestWave = 56;
      data.runsPlayed = 4;
      data.snapshot.wave = 55;
      data.snapshot.player.maxHp = 35;
      data.snapshot.player.hp = 26;
      const raw = JSON.stringify(data);
      localStorage.setItem(key, raw);
      return raw;
    }, STORAGE_KEY);
    await reloadAfterSavePatch(page);
    await expect(page.locator("#wave-banner")).toHaveText("Wave 17 / 30");
    await expect(page.locator("#player-level")).toHaveText("6");
    await expect(page.locator("#stat-wins")).toHaveText("0");
    await expect(page.locator("#player-hp-text")).toHaveText("26/35");
    expect(await page.evaluate(() => localStorage.getItem("critterwave-legacy-100-backup"))).toBe(oldRaw);
    await page.reload();
    await expect(page.locator("#wave-banner")).toHaveText("Wave 17 / 30");
    await expect(page.locator("#player-level")).toHaveText("6");
  });

  test("migrates legacy v6 save to v1.1 on boot", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.removeItem("critterwave-v1.1");
      localStorage.removeItem("critterwave-intro-seen");
      localStorage.setItem(
        "critterwave-v6",
        JSON.stringify({ bestWave: 8, runsPlayed: 2, colorMode: "dark" })
      );
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeVisible();
    await expect(page.locator("#stat-wins")).toHaveText("0");
    const keys = await page.evaluate(() => ({
      current: localStorage.getItem("critterwave-v1.1"),
      legacy: localStorage.getItem("critterwave-v6"),
    }));
    expect(keys.current).toContain('"bestWave":2');
    expect(keys.legacy).toBeNull();
  });
});


for (const width of [320, 390]) {
  test(`Clear Data warning is on its own line at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await startFreshRun(page);
    await clickFooterMenuButton(page, "Clear Data");
    const message = page.locator("#confirm-message");
    await expect(message).toBeVisible();
    await expect(message).toHaveCSS("white-space", "pre-line");
    const bounds = await message.evaluate(el => {
      const text = el.firstChild!;
      const split = text.textContent!.indexOf("\n");
      const first = document.createRange();
      first.setStart(text, 0);
      first.setEnd(text, split);
      const warning = document.createRange();
      warning.setStart(text, split + 1);
      warning.setEnd(text, text.textContent!.length);
      const lines = [...warning.getClientRects()].filter(rect => rect.width > 0);
      return { priorBottom: first.getBoundingClientRect().bottom, lines: lines.length,
        warningTop: warning.getBoundingClientRect().top, text: warning.toString() };
    });
    expect(bounds.text).toBe("This can't be undone.");
    expect(bounds.lines).toBe(1);
    expect(bounds.warningTop).toBeGreaterThanOrEqual(bounds.priorBottom - 1);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Close settings", exact: true }).click();
  });
}
