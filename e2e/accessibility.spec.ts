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


test.describe("Settings radio pointer feedback", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("footer touch buttons keep their normal backgrounds after tapping", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await startFreshRun(page);
    const selectors = ["#help-btn", "#settings-btn", "#sound-toggle", "#quit-btn"];
    for (const selector of selectors) {
      const button = page.locator(selector);
      const background = await button.evaluate(el => getComputedStyle(el).backgroundColor);
      await button.tap();
      if (selector === "#help-btn") await page.getByRole("button", { name: "Close help" }).tap();
      if (selector === "#settings-btn") await page.getByRole("button", { name: "Close settings" }).tap();
      if (selector === "#quit-btn") await page.getByRole("button", { name: "Cancel" }).tap();
      await expect(button).toHaveCSS("background-color", background);
    }
  });

  test("touch selections show only the native checked radio, without a label background", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await startFreshRun(page);
    await page.getByRole("button", { name: "Settings", exact: true }).tap();
    for (const [name, value] of [
      ["game-theme", "device"],
      ["game-theme", "dark"],
      ["game-motion", "off"],
      ["game-music", "low"],
      ["game-sfx", "off"],
      ["game-theme", "light"],
    ]) {
      const radio = page.locator(`input[name="${name}"][value="${value}"]`);
      await radio.tap();
      await expect(radio).toBeChecked();
      const label = radio.locator("..");
      await expect(label).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
  });
});

test("Settings radios preserve visible keyboard focus without a pointer background", async ({ page }) => {
  await startFreshRun(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const light = page.locator('input[name="game-theme"][value="light"]');
  await light.click();
  await expect(light).toBeChecked();
  await expect(light.locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("ArrowRight");
  const dark = page.locator('input[name="game-theme"][value="dark"]');
  await expect(dark).toBeFocused();
  await expect(dark).toBeChecked();
  await expect(dark.locator("..")).toHaveCSS("outline-style", "solid");
  await expect(dark.locator("..")).toHaveCSS("outline-width", "2px");
});


test("footer button hover keeps the normal background and keyboard focus remains visible", async ({ page }) => {
  await startFreshRun(page);
  for (const selector of ["#help-btn", "#settings-btn", "#sound-toggle", "#quit-btn"]) {
    const button = page.locator(selector);
    await page.mouse.move(0, 0);
    const background = await button.evaluate(el => getComputedStyle(el).backgroundColor);
    await button.hover();
    await expect(button).toHaveCSS("background-color", background);
  }
  const sound = page.locator("#sound-toggle");
  await sound.focus();
  await page.keyboard.press("Tab");
  const restart = page.locator("#quit-btn");
  await expect(restart).toBeFocused();
  await expect(restart).toHaveCSS("outline-style", "solid");
});

test("full HYPE has a readable violet light-mode glow and identical static reduced-motion glow on both cards", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await startFreshRun(page, { name: "Moonberry" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('input[name="game-theme"][value="light"]').check();
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).not.toHaveClass(/color-mode-changing/);
  const readings = await page.evaluate(async () => {
    const { applyHeroColorTheme, applyFoeColorTheme } = await import(new URL("/js/game/colors.js", location.href).href);
    const { gameState } = await import(new URL("/js/game/state.js", location.href).href);
    const { render } = await import(new URL("/js/game/presentation.js", location.href).href);
    gameState.hypeLevel = 5;
    gameState.foeHypeLevel = 5;
    gameState.displayedPlayerHype = 5;
    gameState.displayedFoeHype = 5;
    gameState.suppressTeachFlashesThisRender = true;
    render();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    const luminance = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const pixels = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3);
      const [r, g, b] = pixels.map(channel => {
        const v = channel / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return ["green", "amber", "rose", "sky", "coral", "fuchsia"].flatMap(id => {
      applyHeroColorTheme(id);
      applyFoeColorTheme(id);
      return ["player", "foe"].map(side => {
        const wrap = document.getElementById(`${side}-hype-wrap`)!;
        const label = document.getElementById(`${side}-buff`)!;
        const bar = document.getElementById(`${side}-hype-bar`)!;
        const fg = getComputedStyle(label).color;
        const bg = getComputedStyle(wrap.closest(".hp-wrap")!).backgroundColor;
        const l1 = luminance(fg);
        const l2 = luminance(bg);
        return { fg, bg, l1, l2, ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05), shadow: getComputedStyle(bar).boxShadow, halo: getComputedStyle(label, "::after").content };
      });
    });
  });
  for (const reading of readings) {
    expect(reading.fg).toBe("rgb(99, 38, 169)");
    expect(reading.ratio, JSON.stringify(reading)).toBeGreaterThanOrEqual(4.5);
    expect(reading.shadow).toContain("rgba(176, 107, 255, 0.9)");
    expect(reading.halo).toBe("none");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "");
  for (const side of ["player", "foe"]) {
    const bar = page.locator(`#${side}-hype-bar`);
    await expect(bar).toHaveCSS("box-shadow", "rgba(176, 107, 255, 0.9) 0px 0px 10px 2px");
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`tutorial popup text has strong contrast while preserving the yellow outline (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startFreshRun(page, { name: "Moonberry" });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`input[name="game-theme"][value="${theme}"]`).check();
    await page.keyboard.press("Escape");
    await patchSaveSnapshot(page, {
      player: { hp: 1 },
      combatHints: { dismissedAttackHint: true, dismissedDanceHint: true },
    });
    await reloadAfterSavePatch(page);
    const popup = page.locator("#cmd-run-teach");
    await expect(popup).toBeVisible();
    const reading = await popup.evaluate(el => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext("2d")!;
      const luminance = (color: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(channel => {
          const v = channel / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const style = getComputedStyle(el);
      const fg = luminance(style.color);
      const bg = luminance(style.backgroundColor);
      return { ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), border: style.borderColor };
    });
    expect(reading.ratio).toBeGreaterThanOrEqual(6);
    expect(reading.border).toBe("rgb(253, 224, 71)");
  });
}
