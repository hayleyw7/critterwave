import { expect, test } from "@playwright/test";
import { patchSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { startFreshRun } from "./helpers/index.js";

test("setup traps Tab in both directions and returns focus to the battle", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Which critter are you?" });
  await expect(dialog).toBeVisible();
  const first = dialog.locator(".emoji-pick").first();
  const last = dialog.getByRole("button", { name: "Fight!" });
  await expect(page.locator(".game-shell")).toHaveJSProperty("inert", true);
  await last.focus();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  await first.click();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Moonberry");
  await last.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeFocused();
  await expect(page.locator(".game-shell")).toHaveJSProperty("inert", false);
});

test("confirmation traps Tab and Shift+Tab and restores the original control", async ({ page }) => {
  await startFreshRun(page, { name: "Moonberry" });
  const opener = page.getByRole("button", { name: "New Run", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Start a new run?" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const yes = dialog.getByRole("button", { name: "New Run" });
  await expect(page.locator(".game-shell")).toHaveJSProperty("inert", true);
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(yes).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

for (const end of ["lose", "win"] as const) {
  test(`${end} result traps keyboard focus and restart returns to combat`, async ({ page }) => {
    await page.goto(`/?debug=${end}`);
    const dialog = page.getByRole("dialog", { name: end === "win" ? "YOU WIN!" : "GAME OVER" });
    await expect(dialog).toBeVisible();
    const restart = dialog.locator("#restart-btn");
    const summary = dialog.locator("summary");
    await restart.focus();
    await page.keyboard.press("Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(restart).toBeFocused();
    expect(await page.locator("#help-btn").evaluate(el => !!el.closest("[inert]"))).toBe(true);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeFocused();
    expect(await page.locator("#help-btn").evaluate(el => !!el.closest("[inert]"))).toBe(false);
  });
}

test("an open battle log changes historic foe text when device theme changes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await startFreshRun(page, { name: "Moonberry" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('input[name="game-theme"][value="device"]').check();
  await page.keyboard.press("Escape");
  await patchSaveSnapshot(page, { player: { hp: 1 }, foe: { hp: 999, maxHp: 999, attack: 20 }, wave: 2 });
  await reloadAfterSavePatch(page);
  await page.getByRole("button", { name: "Attack", exact: true }).click();
  await expect(page.locator("#game-over-tag")).toHaveText("GAME OVER");
  await page.locator("#game-over summary").click();
  const entry = page.locator("#game-over-battle-log .battle-foe").first();
  await expect(entry).toBeVisible();
  const dark = await entry.evaluate(e => getComputedStyle(e).color);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const light = await entry.evaluate(e => getComputedStyle(e).color);
  expect(light).not.toBe(dark);
  expect(await entry.evaluate(e => getComputedStyle(e.closest("li")!).getPropertyValue("--entry-foe-text").trim())).toMatch(/^#/);
  await expect(page.locator("#game-over-battle-log")).toBeVisible();
});

test("all six HYPE palette labels use legible theme-specific colors", async ({ page }) => {
  await startFreshRun(page, { name: "Moonberry" });
  for (const theme of ["dark", "light"] as const) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`input[name="game-theme"][value="${theme}"]`).check();
    await page.keyboard.press("Escape");
    for (const id of ["green", "amber", "rose", "sky", "coral", "fuchsia"]) {
      const result = await page.evaluate(async ({ id, theme }) => {
        const colorsModule = await import(new URL("/js/game/colors.js", location.href).href);
        colorsModule.applyHeroColorTheme(id);
        const paletteModule = await import(new URL("/js/lib/color-themes.js", location.href).href);
        const colors = paletteModule.colorThemeSurfaces(paletteModule.getColorTheme(id), theme);
        const probe = document.createElement("span");
        probe.style.color = colors.hypeText;
        document.body.append(probe);
        const expected = getComputedStyle(probe).color;
        probe.remove();
        const actual = getComputedStyle(document.getElementById("player-buff")!).color;
        return { actual, expected, text: colors.hypeText, accent: colors.accent };
      }, { id, theme });
      expect(result.actual).toBe(result.expected);
      expect(result.text).not.toBe(result.accent);
    }
  }
});
