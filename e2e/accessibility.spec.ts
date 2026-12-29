import { expect, test } from "@playwright/test";
import { patchSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";
import { startFreshRun } from "./helpers/index.js";

test("setup traps Tab in both directions and returns focus to the battle", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Which critter are you?" });
  await expect(dialog).toBeVisible();
  const first = dialog.locator(".emoji-pick.selected");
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
    await expect(dialog.getByRole("heading")).toBeFocused();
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
  test(`tutorial popup text and highlighted action have strong theme contrast (${theme})`, async ({ page }) => {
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
      const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const commandStyle = getComputedStyle(document.getElementById("cmd-run")!);
      const commandBorder = luminance(commandStyle.borderColor);
      const commandBg = luminance(commandStyle.backgroundColor);
      return { ratio: ratio(fg,bg), popupBorder: style.borderColor, commandBorder: commandStyle.borderColor, commandRatio: ratio(commandBorder,commandBg) };
    });
    expect(reading.ratio).toBeGreaterThanOrEqual(6);
    expect(reading.commandRatio).toBeGreaterThanOrEqual(3);
    expect(reading.popupBorder).toBe("rgb(253, 224, 71)");
    expect(reading.commandBorder).toBe(theme === "light" ? "rgb(99, 38, 169)" : "rgb(253, 224, 71)");
    await expect(page.locator("#cmd-run")).toHaveAttribute("aria-describedby", "cmd-run-teach");
  });
}

test("XP fills preserve the player's color and contrast across all six palettes and both themes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startFreshRun(page, { name: "Moonberry" });
  const themes = ["green", "amber", "rose", "sky", "coral", "fuchsia"] as const;
  const light = ["rgb(0, 125, 67)", "rgb(138, 102, 0)", "rgb(189, 50, 100)", "rgb(0, 120, 173)", "rgb(173, 81, 0)", "rgb(166, 27, 133)"];
  const dark = ["rgb(74, 222, 128)", "rgb(250, 204, 21)", "rgb(251, 113, 133)", "rgb(56, 189, 248)", "rgb(251, 146, 60)", "rgb(240, 110, 200)"];
  await patchSaveSnapshot(page, { wave: 6 });
  await reloadAfterSavePatch(page);
  for (const mode of ["light", "dark"] as const) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`input[name="game-theme"][value="${mode}"]`).check();
    await page.keyboard.press("Escape");
    for (const [index, color] of themes.entries()) {
      const reading = await page.evaluate(async color => {
        const { applyHeroColorTheme } = await import(new URL("/js/game/colors.js", location.href).href);
        applyHeroColorTheme(color);
        const fill = document.getElementById("xp-fill")!;
        const track = fill.parentElement!;
        const hud = fill.closest(".hud")!;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d")!;
        const luminance = (colors: string[]) => {
          ctx.clearRect(0, 0, 1, 1);
          for (const c of colors) {
            ctx.fillStyle = c;
            ctx.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(channel => {
            const v = channel / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const fg = getComputedStyle(fill).backgroundColor;
        const background = [getComputedStyle(hud).backgroundColor, getComputedStyle(track).backgroundColor];
        const base = luminance(background);
        const filled = luminance([...background, fg]);
        return { fg, ratio: (Math.max(base, filled) + 0.05) / (Math.min(base, filled) + 0.05), width: fill.style.width };
      }, color);
      expect(reading.fg).toBe((mode === "light" ? light : dark)[index]);
      expect(reading.ratio, `${mode} ${color}`).toBeGreaterThanOrEqual(3);
      expect(reading.width).toBe("66.6667%");
    }
  }
});

for (const mode of ["light", "dark"] as const) {
  test(`custom keyboard focus rings are visible and theme-appropriate (${mode})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startFreshRun(page, { name: "Moonberry" });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`input[name="game-theme"][value="${mode}"]`).check();
    await page.keyboard.press("Tab");
    const radio = page.locator('input[name="game-motion"][value="device"]');
    await radio.focus();
    await expect(radio).toBeFocused();
    await expect(radio.locator("..")).toHaveCSS("outline-color", mode === "light" ? "rgb(26, 15, 46)" : "rgb(248, 240, 255)");
    await expect(radio.locator("..")).toHaveCSS("outline-width", "2px");
    await expect(radio.locator("..")).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "How to play", exact: true }).click();
    await page.keyboard.press("Tab");
    const link = page.locator("#help-panel .help-feedback").first();
    await link.focus();
    const ring = mode === "light" ? "rgb(26, 15, 46)" : "rgb(248, 240, 255)";
    await expect(link).toHaveCSS("outline-color", ring);
    await expect(link).toHaveCSS("outline-style", "solid");
    await page.setViewportSize({ width: 320, height: 390 });
    const scrollbar = page.locator("#help-panel-scrollbar");
    await expect(scrollbar).toBeVisible();
    await scrollbar.focus();
    await expect(scrollbar).toHaveCSS("outline-color", ring);
    await expect(scrollbar).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    for (const selector of ["#cmd-attack", "#cmd-heal", "#cmd-dance", "#cmd-run"]) {
      const button = page.locator(selector);
      await button.focus();
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS("outline-color", ring);
      await expect(button).toHaveCSS("outline-width", "2px");
      await expect(button).toHaveCSS("outline-style", "solid");
      await expect(button).toHaveCSS("outline-offset", "-3px");
    }
  });
}

for (const mode of ["light", "dark"] as const) {
  test(`keyboard focus stays consistent across title, setup, dialogs, and battle log (${mode})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    await page.goto("/");
    await page.evaluate(mode => {
      localStorage.setItem("critterwave-theme-preference", mode);
      localStorage.removeItem("critterwave-intro-seen");
    }, mode);
    await page.reload();
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect(play).toBeVisible();
    await page.keyboard.press("Tab");
    await play.focus();
    await expect(play).toHaveCSS("outline-color", "rgb(255, 247, 255)");
    await expect(play).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Which critter are you?" })).toBeVisible();
    const ring = mode === "light" ? "rgb(26, 15, 46)" : "rgb(248, 240, 255)";
    const check = async (selector: string) => {
      const element = page.locator(selector).first();
      await element.focus();
      await expect(element).toBeFocused();
      await expect(element).toHaveCSS("outline-style", "solid");
      await expect(element).toHaveCSS("outline-color", ring);
      await expect(element).toHaveCSS("outline-width", "2px");
      return element;
    };
    await check("#hero-picker-scrollbar");
    await check(".emoji-pick");
    await page.keyboard.press("Enter");
    const name = await check("#hero-name-input");
    await name.fill("Moonberry");
    await check("#hero-color-toggle");
    await page.keyboard.press("Enter");
    for (const id of ["green", "amber", "rose", "sky", "coral", "fuchsia"]) {
      await check(`.setup-color-swatch[data-theme="${id}"]`);
    }
    await page.keyboard.press("Enter");
    await check("#setup-start-btn");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeEnabled();
    await check("#quit-btn");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Start a new run?" })).toBeVisible();
    await check("#confirm-cancel");
    await check("#confirm-ok");
    await page.keyboard.press("Escape");
    await check("#settings-btn");
    await page.keyboard.press("Enter");
    await check("#reset-stats-btn");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Delete everything?" })).toBeVisible();
    await check("#confirm-cancel");
    await check("#confirm-ok");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 640 });
    for (const end of ["lose-log", "win-log"]) {
      await page.goto(`/?debug=${end}`);
      await expect(page.locator("#game-over-tag")).toBeVisible();
      await page.keyboard.press("Tab");
      await check("#game-over summary");
      await page.keyboard.press("Enter");
      await expect(page.locator("#game-over-log-scrollbar")).toBeVisible();
      await check("#game-over-log-scrollbar");
      await check("#restart-btn");
    }
  });
}

test("critter picker exposes exclusive radio choices and arrow navigation", async ({ page }) => {
  await page.goto("/");
  const group = page.getByRole("radiogroup", { name: "Which critter are you?" });
  const checked = group.getByRole("radio", { checked: true });
  await expect(checked).toHaveCount(1);
  await expect(checked).toHaveAttribute("tabindex", "0");
  await checked.focus();
  const previous = await checked.getAttribute("aria-label");
  await page.keyboard.press("ArrowRight");
  await expect(checked).toHaveCount(1);
  await expect(checked).toBeFocused();
  await expect(checked).not.toHaveAttribute("aria-label", previous!);
  await expect(group.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
  await group.getByRole("radio", { name: "Rabbit", exact: true }).click();
  await expect(group.getByRole("radio", { name: "Rabbit", exact: true })).toBeChecked();
  await expect(checked).toHaveCount(1);
});

test("screen reader labels identify HYPE owners, settings groups, and help actions", async ({ page }) => {
  await startFreshRun(page, { name: "Moonberry" });
  for (const side of ["Player", "Foe"]) {
    const meter = page.getByRole("progressbar", { name: `${side} HYPE meter` });
    await expect(meter).toHaveAttribute("aria-valuetext", "HYPE 0 of 5");
  }
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  for (const name of ["Theme Dark", "Motion Device", "Music Low", "Effects Off"]) {
    await expect(page.getByRole("radio", { name, exact: true })).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "How to play" }).click();
  expect(await page.locator("#help-panel").ariaSnapshot()).toContain("Attack: Damage foe, then foe attacks.");
});

test("wave transition announces defeat once with the next foe and clears status on game over", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startFreshRun(page, { name: "Moonberry" });
  await patchSaveSnapshot(page, { foe: { hp: 1 }, player: { attack: 99 } });
  await reloadAfterSavePatch(page);
  const status = page.locator("#battle-announcement");
  await page.evaluate(() => {
    const status = document.getElementById("battle-announcement")!;
    const events: string[] = [];
    new MutationObserver(() => { if (status.textContent) events.push(status.textContent); })
      .observe(status, { childList: true, subtree: true, characterData: true });
    (window as any).__battleAnnouncements = events;
  });
  await page.getByRole("button", { name: "Attack", exact: true }).click();
  await expect(status).toContainText("appears!");
  const announcements = await page.evaluate(() => (window as any).__battleAnnouncements as string[]);
  expect(announcements.filter(text => text.includes("damage"))).toHaveLength(1);
  expect(announcements.find(text => text.includes("damage"))).toMatch(/damage, but .* appears!/);
  // Keep the same document so a combat announcement may still be speaking.
  await page.evaluate(async () => {
    const { gameState } = await import(new URL("/js/game/state.js", location.href).href);
    const { render } = await import(new URL("/js/game/presentation.js", location.href).href);
    gameState.player.hp = 1;
    gameState.foe.hp = 999;
    gameState.foe.maxHp = 999;
    gameState.foe.attack = 20;
    render();
  });
  await page.getByRole("button", {name: "Attack", exact: true}).click();
  const result = page.getByRole("dialog", { name: "GAME OVER" });
  await expect(result.getByRole("heading")).toBeFocused();
  await expect(status).toBeEmpty();
  await expect(status).toHaveAttribute("aria-live", "off");
  await expect(status).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator("#game-over-summary")).toContainText("You beat 1 wave.");
  await expect(page.locator("#game-over").getByRole("alert")).toHaveCount(0);
  await expect(page.locator("#battle-text")).not.toHaveAttribute("aria-hidden", "true");
  await expect(result).toHaveAccessibleDescription(/You beat 1 wave/);
  await expect(result.getByRole("heading", {name: "GAME OVER"})).not.toHaveAttribute("aria-describedby", "game-over-summary");
  await page.getByRole("button", { name: "Try Again?" }).click();
  await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeEnabled();
  await expect(status).toHaveAttribute("aria-live", "polite");
  await expect(status).not.toHaveAttribute("aria-hidden", "true");
});

for (const mode of ["light", "dark"] as const) {
  test(`forced colors preserves meters, scrollbar, selection, and removes sprite shadows (${mode})`, async ({ page }) => {
    await page.emulateMedia({colorScheme: mode, forcedColors: "active", reducedMotion: "reduce"});
    await page.goto("/");
    await expect(page.locator(".emoji-pick.selected")).toHaveCSS("forced-color-adjust", "none");
    const scrollbar = page.locator("#hero-picker-scrollbar");
    await expect(scrollbar).toBeVisible();
    await expect(scrollbar.locator(".retro-scrollbar-thumb")).toHaveCSS("forced-color-adjust", "none");
    await startFreshRun(page, {name: "Moonberry"});
    await patchSaveSnapshot(page, {wave: 2, player: {hp: 10}, hypeLevel: 3, foeHypeLevel: 2});
    await reloadAfterSavePatch(page);
    for (const [track, fill] of [["#player-panel .hp-bar", "#player-hp-fill"], ["#foe-panel .hp-bar", "#foe-hp-fill"], ["#player-hype-bar", "#player-hype-fill"], ["#foe-hype-bar", "#foe-hype-fill"], ["#xp-bar", "#xp-fill"]]) {
      const colors = await page.evaluate(([track, fill]) => {
        const bar = getComputedStyle(document.querySelector(track)!);
        const filled = getComputedStyle(document.querySelector(fill)!);
        return {background: bar.backgroundColor, fill: filled.backgroundColor, border: bar.borderTopColor, width: bar.borderTopWidth, gradient: filled.backgroundImage};
      }, [track, fill]);
      expect(colors.background).not.toBe(colors.fill);
      expect(colors.width).toBe("1px");
      expect(colors.border).not.toBe(colors.background);
      expect(colors.gradient).toBe("none");
    }
    await expect(page.locator("#hero-emoji")).toHaveCSS("filter", "none");
    await expect(page.locator("#foe-emoji")).toHaveCSS("filter", "none");
  });
}

test("contrast preference supports On, Off, Device, persists, and never overrides forced colors", async ({ page }) => {
  await page.emulateMedia({contrast: "no-preference", forcedColors: "none", reducedMotion: "reduce"});
  await startFreshRun(page, {name: "Moonberry"});
  const root = page.locator("html");
  const button = page.getByRole("button", {name: "Attack", exact: true});
  const normalBorder = await button.evaluate(el => getComputedStyle(el).borderTopColor);
  await expect(root).not.toHaveAttribute("data-high-contrast", "");
  await page.getByRole("button", {name: "Settings", exact: true}).click();
  await page.getByRole("radio", {name: "Contrast On"}).check();
  await expect(root).toHaveAttribute("data-high-contrast", "");
  await page.getByRole("radio", {name: "Contrast Off"}).check();
  await expect(root).not.toHaveAttribute("data-high-contrast", "");
  await page.emulateMedia({contrast: "more"});
  await expect(root).not.toHaveAttribute("data-high-contrast", "");
  await page.getByRole("radio", {name: "Contrast Device"}).check();
  await expect(root).toHaveAttribute("data-high-contrast", "");
  await page.emulateMedia({contrast: "no-preference"});
  await expect(root).not.toHaveAttribute("data-high-contrast", "");
  await page.getByRole("radio", {name: "Contrast On"}).check();
  await page.reload();
  await expect(root).toHaveAttribute("data-high-contrast", "");
  await expect(page.getByRole("radio", {name: "Contrast On"})).toBeChecked();
  await page.getByRole("radio", {name: "Contrast Off"}).check();
  await page.keyboard.press("Escape");
  await expect(button).toHaveCSS("border-top-color", normalBorder);
  await page.emulateMedia({forcedColors: "active"});
  await expect(page.locator("#player-hp-fill")).toHaveCSS("forced-color-adjust", "none");
  await expect(root).not.toHaveAttribute("data-high-contrast", "");
});

for (const mode of ["light", "dark"] as const) {
  test(`first-time HP flash and action tutorial use matching theme highlights (${mode})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "no-preference" });
    await startFreshRun(page, { name: "Moonberry" });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.locator(`input[name="game-theme"][value="${mode}"]`).check();
    await page.keyboard.press("Escape");
    const bar = page.locator("#player-panel .hp-bar");
    const reading = await bar.evaluate(async element => {
      element.classList.add("hp-first-heal-flash");
      const animation = element.getAnimations().find(anim => (anim as CSSAnimation).animationName === "hp-teach-pulse");
      if (!animation) throw new Error("HP teaching animation missing");
      await animation.ready;
      animation.pause();
      animation.currentTime = 225;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      return { outline: getComputedStyle(element).outlineColor, shadow: getComputedStyle(element).boxShadow };
    });
    expect(reading.outline).toBe(mode === "light" ? "rgb(99, 38, 169)" : "rgb(253, 224, 71)");
    expect(reading.shadow).toContain(mode === "light" ? "rgba(176, 107, 255, 0.9)" : "rgba(253, 224, 71, 0.85)");
    const tutorialBorder = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--hint-flash-border)";
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    expect(tutorialBorder).toBe(mode === "light" ? "rgb(99, 38, 169)" : "rgb(253, 224, 71)");
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`monochrome contrast uses a readable ${theme} palette and restores normal colors`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, contrast: "no-preference", forcedColors: "none", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await startFreshRun(page, { name: "Moonberry" });
    const foreground = theme === "light" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)";
    const background = theme === "light" ? "rgb(255, 255, 255)" : "rgb(0, 0, 0)";
    const player = page.locator("#player-panel");
    const attack = page.getByRole("button", { name: "Attack", exact: true });
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("radio", { name: `Theme ${theme === "light" ? "Light" : "Dark"}` }).check();
    const normal = await player.evaluate(el => getComputedStyle(el).borderTopColor);
    await page.getByRole("radio", { name: "Contrast On" }).check();
    await expect(page.locator(".settings-panel")).toHaveCSS("background-color", background);
    await expect(page.locator(".settings-panel")).toHaveCSS("color", foreground);
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveCSS("background-color", background);
    await expect(attack).toHaveCSS("color", foreground);
    await expect(player).toHaveCSS("border-top-color", foreground);
    await expect(player.locator(".name-plate")).toHaveCSS("background-color", foreground);
    await expect(player.locator(".name-plate")).toHaveCSS("color", background);
    await expect(page.locator("#player-hp-fill")).toHaveCSS("background-color", foreground);
    await expect(page.locator("#xp-fill")).toHaveCSS("background-color", foreground);
    await expect(player.locator(".hype-bar")).toHaveCSS("outline-color", foreground);
    const popColors = await page.evaluate(() => {
      const pop = document.createElement("span");
      pop.className = "damage-pop hype-pop";
      document.body.append(pop);
      const style = getComputedStyle(pop);
      const colors = { color: style.color, shadow: style.textShadow };
      pop.remove();
      return colors;
    });
    expect(popColors.color).toBe(foreground);
    expect(popColors.shadow).not.toContain("250, 204, 21");
    await expect(page.locator(".emoji-sprite").first()).toHaveCSS("filter", "none");
    await player.locator(".hp-bar").evaluate(el => el.classList.add("hp-low"));
    await expect(player.locator(".hp-bar")).toHaveCSS("outline-style", "dashed");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("radio", { name: "Contrast Off" }).check();
    await page.keyboard.press("Escape");
    await expect(player).toHaveCSS("border-top-color", normal);
  });
}
