import { expect, test, type Page } from "@playwright/test";
import { DANCE_OPENERS, DANCE_RESPONSES } from "../src/content/dance-responses.js";
import { FOES } from "../src/data/foes-data.js";

const landscape = { width: 844, height: 390 };
const portrait = { width: 390, height: 844 };

async function withinViewport(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const loc = page.locator(selector);
    await expect(loc).toBeVisible();
    const box = await loc.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width, selector).toBeLessThanOrEqual(viewport.width + 1);
    expect(box!.y, selector).toBeGreaterThanOrEqual(-1);
    expect(box!.y + box!.height, selector).toBeLessThanOrEqual(viewport.height + 1);
  }
}

test("touch landscape shows the title, picker, complete battle and menus and preserves progress through rotation", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, isMobile: true, hasTouch: true, viewport: landscape, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await withinViewport(page, ["#title-screen-wordmark", "#title-screen-play", ".title-screen-credit"]);
  await page.getByRole("button", { name: "Play", exact: true }).tap();
  const picker = page.getByRole("dialog", { name: "Which critter are you?" });
  await expect(picker).toBeVisible();
  await expect(page.locator(".emoji-pick[data-emoji='😈']")).toHaveCount(0);
  const last = picker.locator(".emoji-pick").last();
  await last.click();
  const selected = await last.getAttribute("data-emoji");
  await page.locator("#hero-name-input").fill("Moonberry");
  await page.setViewportSize(portrait);
  await expect(page.locator(".emoji-pick[aria-pressed='true']")).toHaveAttribute("data-emoji", selected!);
  await page.setViewportSize(landscape);
  await expect(page.locator(".emoji-pick[aria-pressed='true']")).toHaveAttribute("data-emoji", selected!);
  await withinViewport(page, ["#hero-name-input", "#hero-color-toggle", "#setup-start-btn"]);
  await page.locator("#setup-start-btn").tap();
  await expect(page.locator("#cmd-attack")).toBeEnabled();

  const important = ["#wave-banner", "#xp-bar", "#player-panel .hero-status", "#foe-panel .enemy-status", "#hero-emoji", "#foe-emoji", "#cmd-attack", "#cmd-heal", "#cmd-dance", "#cmd-run", "#battle-text", ".records-bar"];
  await withinViewport(page, important);
  const before = await page.evaluate(() => ["hero-name", "foe-name", "wave-banner", "turn-label", "player-hp-text", "foe-hp-text", "player-buff", "foe-buff"].map(id => document.getElementById(id)?.textContent));
  await page.setViewportSize(portrait);
  await withinViewport(page, important);
  await page.setViewportSize(landscape);
  await withinViewport(page, important);
  expect(await page.evaluate(() => ["hero-name", "foe-name", "wave-banner", "turn-label", "player-hp-text", "foe-hp-text", "player-buff", "foe-buff"].map(id => document.getElementById(id)?.textContent))).toEqual(before);

  await page.locator("#help-btn").tap();
  await withinViewport(page, ["#help-panel", "#help-close"]);
  const help = page.locator("#help-panel");
  await expect(help.getByRole("link", { name: "More from Bunhouse Labs" })).toBeVisible();
  await page.setViewportSize(portrait);
  await expect(help).toBeVisible();
  await page.setViewportSize(landscape);
  await page.locator("#help-close").tap();

  await page.locator("#settings-btn").tap();
  await withinViewport(page, ["#settings-panel", "#settings-close", "#reset-stats-btn"]);
  await page.locator('input[name="game-theme"][value="light"]').check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.locator("#settings-close").tap();
  await page.locator("#quit-btn").tap();
  await withinViewport(page, ["#confirm-panel", "#confirm-ok", "#confirm-cancel"]);
  await page.locator("#confirm-cancel").tap();
  await withinViewport(page, important);
  await context.close();
});

test("short narrow landscape gives access to all battle controls rather than clipping the game", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, isMobile: true, hasTouch: true, viewport: { width: 568, height: 320 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await page.getByRole("button", { name: "Play", exact: true }).tap();
  await page.locator(".emoji-pick").first().click();
  await page.locator("#hero-name-input").fill("Moonberry");
  await page.locator("#setup-start-btn").tap();
  for (const id of ["#cmd-attack", "#cmd-heal", "#cmd-dance", "#cmd-run", "#help-btn", "#settings-btn"]) {
    await page.locator(id).scrollIntoViewIfNeeded();
    await expect(page.locator(id)).toBeInViewport({ ratio: 0.9 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await context.close();
});

test("both installed-app manifests allow either orientation", async ({ request }) => {
  for (const path of ["/site.webmanifest", "/site-light.webmanifest"]) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect((await response.json()).orientation).toBe("any");
  }
});

test("victory overlay stays opaque in both themes and orientations", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, isMobile: true, hasTouch: true, viewport: landscape, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await page.getByRole("button", { name: "Play", exact: true }).tap();
  await expect(page.locator("#hero-name-input")).toBeVisible();
  await page.goto(baseURL + "?debug=win");
  const overlay = page.locator("#game-over");
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveClass(/game-victory/);
  for (const theme of ["dark", "light"]) {
    await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
    for (const vp of [landscape, portrait]) {
      await page.setViewportSize(vp);
      await expect(overlay).toHaveCSS("backdrop-filter", "none");
      const info = await overlay.evaluate(el => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return { bg: style.backgroundColor, viewport: rect.x === 0 && rect.y === 0 && rect.width === innerWidth && rect.height === innerHeight };
      });
      expect(info.viewport).toBe(true);
      expect(info.bg).toBe(theme === "dark" ? "rgb(10, 6, 18)" : "rgb(248, 240, 255)");
      await expect(overlay.locator(".victory-emoji-layer")).toBeVisible();
      await withinViewport(page, ["#game-over .game-over-panel", "#restart-btn"]);
    }
  }
  await context.close();
});


test("landscape battle messages fit without shifting controls or scrolling", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, isMobile: true, hasTouch: true, viewport: landscape, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await page.getByRole("button", { name: "Play", exact: true }).tap();
  await page.locator(".emoji-pick").first().click();
  await page.locator("#hero-name-input").fill("Moonberry");
  await page.locator("#setup-start-btn").tap();
  await expect(page.locator("#cmd-attack")).toBeEnabled();
  await page.evaluate(() => document.fonts.ready);
  const selectors = [".battle-stage", ".hero-status", ".enemy-status", "#hero-emoji", "#foe-emoji", ".dialog-box", ".command-menu", "#cmd-attack", "#cmd-heal", "#cmd-dance", "#cmd-run", ".records-bar"];
  const longestFoe = [...FOES].sort((a, b) => b.name.length - a.name.length)[0]!.name;
  const messages = [
    ["You cha-cha with unearned swagger. +1 HYPE", "Skulking Skunk whispers teach me with awe."],
    ...DANCE_OPENERS.flatMap(opener => DANCE_RESPONSES.map(response => [opener + " MAX HYPE", response.message.replace("{foe}", longestFoe) + " MAX HYPE"])),
    [`You hit ${longestFoe} for 999 damage.`, `${longestFoe} hits you for 999 damage.`],
  ];
  for (const viewport of [landscape, { width: 760, height: 360 }, { width: 667, height: 375 }, { width: 568, height: 320 }, { width: 1024, height: 600 }]) {
    await page.setViewportSize(viewport);
    const failures = await page.evaluate(({selectors, messages}) => {
      const log = document.querySelector<HTMLElement>("#battle-text")!;
      const box = document.querySelector<HTMLElement>(".dialog-box")!;
      const bounds = () => JSON.stringify(selectors.map(selector => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      }));
      log.textContent = "A foe appears!";
      const before = bounds();
      const failures: string[] = [];
      for (const lines of messages) {
        log.replaceChildren(...lines.map((text, index) => {
          const span = document.createElement("span");
          span.className = `battle-line battle-${index ? "foe" : "player"}`;
          span.textContent = text;
          return span;
        }));
        if (bounds() !== before) failures.push("Layout shifted: " + lines.join(" / "));
        if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) {
          failures.push(`Message doesn't fit (${box.scrollHeight}/${box.clientHeight}): ${lines.join(" / ")}`);
        }
        if (failures.length >= 5) break;
      }
      return failures;
    }, { selectors, messages });
    expect(failures, JSON.stringify(viewport)).toEqual([]);
  }
  await context.close();
});
