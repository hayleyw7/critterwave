import { expect, test } from "@playwright/test";
import { patchSaveSnapshot, readSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { FOES } from "../src/data/foes-data.js";
import { clearSave, startFreshRun, STORAGE_KEY } from "./helpers/index.js";

test.describe("setup — hero color", () => {
  test("new players receive a random color and the setup draft retains it after reload", async ({ page }) => {
    await page.addInitScript(() => {
      const seen = sessionStorage.getItem("color-test-initialized");
      Math.random = () => seen ? 0.1 : 0.6;
      sessionStorage.setItem("color-test-initialized", "1");
    });
    await page.goto("/");
    await expect(page.locator("#character-setup")).toBeVisible();
    const color = page.locator("#hero-color-toggle");
    await expect(color).toHaveAttribute("aria-label", "Card color: Sky");
    await page.reload();
    await expect(color).toHaveAttribute("aria-label", "Card color: Sky");
    await color.click();
    await page.locator('.setup-color-swatch[data-theme="amber"]').click();
    await page.reload();
    await expect(color).toHaveAttribute("aria-label", "Card color: Gold");
  });

  test("picker saves heroColorTheme and applies it after reload", async ({ page }) => {
    await clearSave(page);
    await page.locator(".emoji-pick").first().click();
    await page.getByLabel("Name").fill("Color Cat");
    await page.locator("#hero-color-toggle").click();
    await page.locator('.setup-color-swatch[data-theme="rose"]').click();
    await page.getByRole("button", { name: "Fight!" }).click();
    await expect(page.getByLabel("Combat actions")).toBeVisible();

    const saveMidRun = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { heroColorTheme?: string }) : null;
    }, STORAGE_KEY);
    expect(saveMidRun?.heroColorTheme).toBe("rose");

    await page.reload();
    await expect(page.getByLabel("Combat actions")).toBeVisible();
    const playerAccent = await page.locator("#player-panel").evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--hero").trim()
    );
    expect(playerAccent).toBeTruthy();
  });
});

test.describe("app — theme on setup", () => {
  test("setup screen reflects saved light theme on boot", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(
      (key) => {
        localStorage.setItem(
          key,
          JSON.stringify({ colorMode: "light", bestWave: 0, runsPlayed: 0, setupActive: true })
        );
      },
      STORAGE_KEY
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("#character-setup")).toBeVisible();
    await expect(page.locator(".setup-panel")).toBeVisible();
  });
});

test.describe("combat — command button text colors", () => {
  test("each action button uses its themed text color, not generic dialog text", async ({
    page,
  }) => {
    await startFreshRun(page);
    const { attack, heal, dance, run, dialogText } = await page.evaluate(() => {
      const colorOf = (id: string) =>
        getComputedStyle(document.getElementById(id)!).color;
      return {
        attack: colorOf("cmd-attack"),
        heal: colorOf("cmd-heal"),
        dance: colorOf("cmd-dance"),
        run: colorOf("cmd-run"),
        dialogText: getComputedStyle(document.querySelector(".dialog-box")!).color,
      };
    });

    expect(attack).not.toBe(dialogText);
    expect(heal).not.toBe(dialogText);
    expect(dance).not.toBe(dialogText);
    expect(run).not.toBe(dialogText);
    expect(new Set([attack, heal, dance, run]).size).toBe(4);
  });
});

test.describe("app — help action colors", () => {
  test("help modal action terms use combat command color classes", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "How to play" }).click();
    await expect(page.locator(".help-action-attack")).toBeVisible();
    await expect(page.locator(".help-action-heal")).toBeVisible();
    await expect(page.locator(".help-action-dance")).toBeVisible();
    await expect(page.locator(".help-action-run")).toBeVisible();

    await expect(page.locator(".help-action-attack")).toHaveClass(/help-action-attack/);
    await expect(page.locator(".help-action-heal")).toHaveClass(/help-action-heal/);
    await expect(page.locator(".help-action-dance")).toHaveClass(/help-action-dance/);
    await expect(page.locator(".help-action-run")).toHaveClass(/help-action-run/);
  });
});

test.describe("persistence — confirm dialog", () => {
  test("blocks combat actions while confirm is open", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "New Run", exact: true }).click();
    await expect(page.locator("#confirm-overlay")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Start a new run?" })).toBeVisible();

    const turnBefore = await page.locator("#turn-label").textContent();
    const attackBlocked = await page.locator("#cmd-attack").evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      );
      return top !== el && !el.contains(top);
    });
    expect(attackBlocked).toBe(true);
    await expect(page.locator("#turn-label")).toHaveText(turnBefore ?? "");

    await page.locator("#confirm-cancel").click();
    await expect(page.locator("#confirm-overlay")).toHaveClass(/hidden/);
    await expect(page.locator("#cmd-attack")).toBeEnabled();
  });
});

test.describe("presentation — level boundary", () => {
  test("shows updated level stat after crossing a level band", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, { wave: 4 });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#player-level")).toHaveText("2");
    await patchSaveSnapshot(page, { wave: 5 });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#player-level")).toHaveText("2");
    await patchSaveSnapshot(page, { wave: 7 });
    await reloadAfterSavePatch(page);
    await expect(page.locator("#player-level")).toHaveText("3");
    await expect(page.locator("#wave-banner")).toContainText("Wave 7");
  });
});

test.describe("game-over — restart and victory", () => {
  test("try again restarts combat from wave 1", async ({ page }) => {
    await page.goto("/?debug=lose");
    await expect(page.getByRole("button", { name: "Try Again?" })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole("button", { name: "Try Again?" }).click();
    await expect(page.locator("#game-over")).toHaveClass(/hidden/);
    await expect(page.getByLabel("Combat actions")).toBeVisible();
    await expect(page.locator("#wave-banner")).toContainText("Wave 1");
  });

  test("victory celebrates only the 30 foes defeated in this run, once each, and respects motion and viewport size", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?debug=win-log");
    await expect(page.locator("#game-over")).toBeVisible({ timeout: 15_000 });
    const layer = page.locator("#victory-emoji-layer");
    const sprites = layer.locator(".victory-emoji");
    await expect(layer).not.toHaveClass(/hidden/);
    await expect(sprites).toHaveCount(30, { timeout: 10_000 });

    const saved = await readSaveSnapshot(page);
    const order = saved.foeOrderIds as string[];
    const queue = saved.foeQueueIds as string[];
    const skipped = saved.deferredFoeIds as string[];
    const finalFoe = saved.foe as { id: string; hp: number };
    const player = saved.player as { emoji: string };
    const byId = new Map(FOES.map((foe) => [foe.id, foe.emoji]));
    expect(finalFoe.hp).toBe(0);
    expect(skipped.length).toBeGreaterThan(0);
    const expected = order.filter(id =>
      !skipped.includes(id) && (!queue.includes(id) || id === finalFoe.id)
    ).map(id => byId.get(id)!).sort();
    expect(expected).toHaveLength(30);
    const actual = (await sprites.allTextContents()).sort();
    expect(actual).toEqual(expected);
    expect(new Set(actual).size).toBe(30);
    expect(actual).not.toContain(player.emoji);
    for (const id of skipped) expect(actual).not.toContain(byId.get(id));

    const desktopSizes = await sprites.evaluateAll(els => els.map(el => parseFloat(getComputedStyle(el).fontSize)));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(layer.locator(".victory-emoji-static")).toHaveCount(30);
    expect((await sprites.allTextContents()).sort()).toEqual(expected);

    await page.setViewportSize({ width: 390, height: 844 });
    // Reload the saved victory, not the debug campaign.
    await page.goto("/");
    await expect(page.locator("#game-over")).toBeVisible();
    await expect(layer.locator(".victory-emoji-static")).toHaveCount(30);
    expect((await sprites.allTextContents()).sort()).toEqual(expected);
    const mobileSizes = await sprites.evaluateAll(els => els.map(el => parseFloat(getComputedStyle(el).fontSize)));
    expect(Math.min(...desktopSizes)).toBeGreaterThan(Math.max(...mobileSizes));
    expect(await sprites.evaluateAll(els => els.every(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
    }))).toBe(true);
  });

  test("the empty instant debug win does not pretend to have defeated critters", async ({ page }) => {
    await page.goto("/?debug=win");
    await expect(page.locator("#game-over")).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#victory-emoji-layer .victory-emoji")).toHaveCount(0);
  });
});
