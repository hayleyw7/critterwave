import { expect, test, type Page } from "@playwright/test";
import { patchSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { clearSave, clickCombatRun, startFreshRun, STORAGE_KEY } from "./helpers/index.js";
import { clickFooterMenuButton } from "./helpers/app.js";

  test("Best and Wins live in the footer not the top hud", async ({ page }) => {
    await startFreshRun(page);
    await expect(page.locator(".records-bar #stat-best")).toBeVisible();
    await expect(page.locator(".records-bar #stat-wins")).toBeHidden();
    await expect(page.locator(".hud-stats #stat-wins")).toHaveCount(0);
    await expect(page.getByText("Best", { exact: true })).toBeVisible();
  });

  test("compact one-line footer on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startFreshRun(page);
    await expect(page.getByText("Best", { exact: true })).toBeVisible();
    await expect(page.getByText("Runs", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "How to play" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New Run" })).toBeVisible();
    await page.getByRole("button", { name: "New Run", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Start a new run?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#confirm-overlay")).toBeHidden();
    await expect(page.locator(".records-stat-label--long").first()).toBeHidden();
    await expect(page.locator(".records-stat-label--short").first()).toBeVisible();
    // The compact label must also be exposed to assistive technologies.
    expect(await page.locator(".records-stats").ariaSnapshot()).toMatch(/Runs\s+\d+/);
  });

  test("help modal opens and closes from footer", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "How to play" }).click();
    await expect(page.locator("#help-overlay")).toBeVisible();
    await expect(page.getByRole("heading", { name: "How to Play" })).toBeVisible();
    await expect(page.locator("#help-overlay")).toContainText("Dance");
    await expect(page.locator(".help-goal")).toHaveText("Defeat 30 waves of critters!");
    await page.reload();
    await expect(page.locator("#help-overlay")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#help-overlay")).toHaveClass(/hidden/);
    await page.reload();
    await expect(page.locator("#help-overlay")).toHaveClass(/hidden/);
  });

  test("theme toggle switches palette and persists", async ({ page }) => {
    await startFreshRun(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator('input[name="game-theme"][value="light"]').check();
    await page.getByRole("button", { name: "Close settings" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /site-light\.webmanifest$/
    );
    await expect(page.locator("#battle-text")).toHaveCSS("color", "rgb(26, 15, 46)");

    const saveAfterToggle = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { colorMode?: string }) : null;
    }, STORAGE_KEY);
    expect(saveAfterToggle?.colorMode).toBe("light");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      "href",
      /site-light\.webmanifest$/
    );
    await expect(page.getByRole("button", { name: "Settings" })).toBeVisible();
  });

test.describe("ui labels", () => {
  test("independent levels and global mute restore prior settings even after reload", async ({ page }) => {
    await startFreshRun(page);
    const settings = () => page.getByRole("button", { name: "Settings", exact: true }).click();
    const close = () => page.getByRole("button", { name: "Close settings" }).click();
    const level = (channel: string, value: string) => page.locator(`input[name="game-${channel}"][value="${value}"]`);
    await settings();
    await level("music", "low").check();
    await level("sfx", "high").check();
    await close();
    await page.getByRole("button", { name: "Mute sound", exact: true }).click();
    await settings();
    await expect(level("music", "off")).toBeChecked();
    await expect(level("sfx", "off")).toBeChecked();
    await close();
    await page.reload();
    await page.getByRole("button", { name: "Unmute sound", exact: true }).click();
    await settings();
    await expect(level("music", "low")).toBeChecked();
    await expect(level("sfx", "high")).toBeChecked();
    await page.locator('input[name="game-theme"][value="device"]').check();
    await page.emulateMedia({colorScheme: "light"});
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({colorScheme: "dark"});
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator('input[name="game-theme"][value="device"]')).toBeChecked();
  });

  test("shows Best and new run labels", async ({ page }) => {
    await startFreshRun(page);
    await expect(page.getByText("Best", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "New Run", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Start a new run?" })).toBeVisible();
  });

  test("shows title case footer and restart labels", async ({ page }) => {
    await startFreshRun(page);
    await expect(page.getByText("Runs Played")).toBeVisible();
    await expect(page.getByRole("button", { name: "New Run" })).toBeVisible();
    await patchSaveSnapshot(page, {
      player: { hp: 1, maxHp: 20 },
      foe: { attack: 20 },
    });
    await reloadAfterSavePatch(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#cmd-attack")).toBeEnabled({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Try Again?" })).toBeVisible({
      timeout: 15_000,
    });
  });
});


test("Clear Data is a borderless theme-aware button", async ({ page }) => {
  await startFreshRun(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const clear = page.getByRole("button", { name: "Clear Data", exact: true });
  for (const theme of ["dark", "light"]) {
    await page.locator(`input[name="game-theme"][value="${theme}"]`).check();
    await expect(clear).toHaveCSS("border-top-width", "0px");
    await expect(clear).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  }
  await clear.click();
  await expect(page.locator("#settings-overlay")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Delete everything?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#settings-overlay")).toBeVisible();
  await expect(clear).toBeFocused();
});


test("battle cards switch at 615px without overlapping stats, including just above the breakpoint", async ({ page }) => {
  await startFreshRun(page);
  for (const width of [535, 615, 616]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".portrait-notice")).toBeHidden();
    await expect(page.locator("#player-panel")).toHaveCSS("display", width <= 615 ? "contents" : "grid");
    for (const group of await page.locator(".stat-group").all()) {
      const fits = await group.evaluate(el => {
        const left = el.querySelector(".stat-left > :last-child")!.getBoundingClientRect();
        const hype = el.querySelector(".hype-stat-wrap .hype-stat")!.getBoundingClientRect();
        const bounds = el.getBoundingClientRect();
        return (left.right <= hype.left + 1 || left.bottom <= hype.top + 1)
          && left.left >= bounds.left - 1 && hype.right <= bounds.right + 1
          && el.scrollWidth <= el.clientWidth + 1;
      });
      expect(fits, `battle stats fit at ${width}px`).toBe(true);
    }
  }
});

test("large Wins values move Runs naturally without overlapping the footer buttons", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startFreshRun(page);
  const runs = page.locator('#stat-runs');
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    Object.assign(data, { wins: 1, bestWave: 30, runsPlayed: 1 });
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  await page.reload();
  await expect(page.locator('#stat-wins')).toBeVisible();
  const before = (await runs.boundingBox())!.x;
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.wins = 1234;
    data.runsPlayed = 5678;
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  await page.reload();
  await expect(page.locator('#stat-wins')).toHaveText('1234');
  await expect(runs).toHaveText('5678');
  expect((await runs.boundingBox())!.x).toBeGreaterThan(before);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const footer = await page.locator('.records-bar').boundingBox();
    const buttons = await page.locator('.meta-actions').boundingBox();
    const stats = await page.locator('.records-stats').boundingBox();
    expect(footer && buttons && stats).toBeTruthy();
    expect(buttons!.x + buttons!.width).toBeLessThanOrEqual(footer!.x + footer!.width + 1);
    expect(stats!.x + stats!.width).toBeLessThanOrEqual(footer!.x + footer!.width + 1);
    expect(buttons!.y >= stats!.y + stats!.height - 1 || buttons!.x >= stats!.x + stats!.width - 1).toBeTruthy();
  }
});

test("turning on either channel from Settings restores the speaker icon immediately and persists", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await startFreshRun(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const speaker = page.locator('#sound-toggle');
  const settings = () => page.getByRole('button', {name:'Settings', exact:true}).click();
  const close = () => page.getByRole('button', {name:'Close settings'}).click();
  const level = (channel: string, value: string) => page.locator(`input[name="game-${channel}"][value="${value}"]`);
  for (const channel of ['music', 'sfx']) {
    const other = channel === 'music' ? 'sfx' : 'music';
    await speaker.click();
    await expect(speaker).toHaveAttribute('aria-label','Unmute sound');
    await expect(speaker.locator('.speaker-off')).toBeVisible();
    await settings();
    await expect(level(channel,'off')).toBeChecked();
    await expect(level(other,'off')).toBeChecked();
    await level(channel,'low').check();
    await expect(speaker).toHaveAttribute('aria-label','Mute sound');
    await expect(speaker).toHaveAttribute('aria-pressed','false');
    await expect(level(other,'off')).toBeChecked();
    await close();
    await expect(speaker.locator('.speaker-on')).toBeVisible();
    await page.reload();
    await expect(speaker).toHaveAttribute('aria-label','Mute sound');
    await settings();
    await expect(level(channel,'low')).toBeChecked();
    await expect(level(other,'off')).toBeChecked();
    await close();
  }
});
