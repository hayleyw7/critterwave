import { expect, test, type Page } from "@playwright/test";
import { startFreshRun } from "./helpers/index.js";
import { patchSaveSnapshot, readSaveSnapshot, reloadAfterSavePatch } from "./helpers/save.js";

const widths = [320, 340, 351, 360, 375, 390, 412, 430, 480, 535, 615, 616, 768, 1280];

async function expectAlignedStats(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  const cards = await page.locator('.status-panel').evaluateAll(panels => panels.map(panel => {
    const rect = (selector: string) => panel.querySelector(selector)!.getBoundingClientRect();
    const group = panel.querySelector('.stat-group') as HTMLElement;
    const bounds = group.getBoundingClientRect();
    const lv = rect('.stat-left > :first-child');
    const atk = rect('.stat-left > :last-child');
    const left = rect('.stat-left');
    const hype = rect('.hype-stat-wrap');
    const hypeLabel = rect('.hype-stat');
    const hypeBar = rect('.hype-bar');
    return {
      healthY: rect('.hp-bar').top,
      nameY: rect('.name-plate').top,
      height: panel.getBoundingClientRect().height,
      textSize: parseFloat(getComputedStyle(panel.querySelector('.stat-mini')!).fontSize),
      groupWidth: group.clientWidth,
      scrollWidth: group.scrollWidth,
      hypeRightGap: bounds.right - hypeLabel.right,
      groupFits: group.scrollWidth <= group.clientWidth + 1,
      singleRow: lv.right <= atk.left + 1 && Math.abs(lv.top - atk.top) <= 1 && left.right <= hype.left + 1 && Math.abs(left.bottom - hype.bottom) <= 1,
      fullyVisible: lv.left >= bounds.left - 1 && hypeLabel.right <= bounds.right + 1 && hypeBar.right <= bounds.right + 1 && hypeBar.width > 0,
    };
  }));
  expect(cards).toHaveLength(2);
  for (const card of cards) {
    expect(card.singleRow, `LV, ATK, HYPE share one row at ${width}px`).toBeTruthy();
    expect(card.groupFits && card.fullyVisible, `visible without clipping at ${width}px: ${JSON.stringify(card)}`).toBeTruthy();
    expect(card.textSize, `readable at ${width}px`).toBeGreaterThanOrEqual(12);
    if (width >= 390) expect(card.textSize, `normal stat text size at ${width}px`).toBeCloseTo(16.2, 1);
  }
  expect(Math.abs(cards[0].healthY - cards[1].healthY), `health bars align at ${width}px`).toBeLessThanOrEqual(1);
  expect(Math.abs(cards[0].nameY - cards[1].nameY)).toBeLessThanOrEqual(1);
  expect(Math.abs(cards[0].height - cards[1].height)).toBeLessThanOrEqual(1);
}

for (const theme of ['dark', 'light']) {
  test(`stat rows stay aligned across real HYPE and level changes (${theme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await startFreshRun(page);
    if (theme === 'light') {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.locator('input[name="game-theme"][value="light"]').check();
      await page.getByRole('button', { name: 'Close settings' }).click();
    }
    const initial = await readSaveSnapshot(page);
    const queue = initial.foeQueueIds as string[];
    await patchSaveSnapshot(page, { hypeLevel: 4, foeHypeLevel: 2 });
    await reloadAfterSavePatch(page);
    await expect(page.locator('#player-attack')).toHaveText('9');
    for (const width of widths) await expectAlignedStats(page, width);
    // Reproduce the reported case by actually dancing to 5/5 HYPE on wave one.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { Math.random = () => 0; });
    await page.getByRole('button', { name: 'Dance', exact: true }).click();
    await expect(page.locator('#player-buff')).toHaveText('HYPE 5/5');
    await expect(page.locator('#player-attack')).toHaveText('10');
    await expect(page.getByRole('button', { name: 'Dance', exact: true })).toBeEnabled();
    for (const width of widths) await expectAlignedStats(page, width);
    // Late campaign, both HYPE meters filled and both stat labels may have two digits.
    await patchSaveSnapshot(page, { wave: 28, foeQueueIds: queue.slice(0, 6), deferredFoeIds: queue.slice(6, 73), hypeLevel: 5, foeHypeLevel: 5 });
    await reloadAfterSavePatch(page);
    await expect(page.locator('#player-level')).toHaveText('10');
    await expect(page.locator('#player-attack')).toHaveText('19');
    await expect(page.locator('#foe-buff')).toHaveText('HYPE 5/5');
    for (const width of widths) await expectAlignedStats(page, width);
  });
}
