import { expect, test, type Page } from "@playwright/test";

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

test("both installed-app manifests require portrait orientation", async ({ request }) => {
  for (const path of ["/site.webmanifest", "/site-light.webmanifest"]) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    expect((await response.json()).orientation).toBe("portrait");
  }
});

test("victory overlay stays opaque in both themes on mobile", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, isMobile: true, hasTouch: true, viewport: portrait, reducedMotion: "reduce" });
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
    for (const vp of [portrait, { width: 430, height: 920 }]) {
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
