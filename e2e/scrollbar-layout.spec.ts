import { expect, test, type Page } from "@playwright/test";
import { startFreshRun } from "./helpers/index.js";

const LOG = '#game-over-battle-log';
const LOG_TRACK = '#game-over-log-scrollbar';
const PICKER = '#hero-picker';
const PICKER_TRACK = '#hero-picker-scrollbar';

async function expectScrollbar(page: Page, selector: string) {
  const track = page.locator(selector);
  await expect(track).toBeVisible();
  await expect(track).toHaveAttribute('role', 'scrollbar');
  const { width, thumbWidth, thumbHeight, rightGap, borderWidth, color, standardColor, trackColor, theme } = await track.evaluate(element => {
    const thumb = element.querySelector('.retro-scrollbar-thumb')!;
    const t = element.getBoundingClientRect();
    const b = thumb.getBoundingClientRect();
    return { width:t.width, thumbWidth:b.width, thumbHeight:b.height, rightGap:t.right-b.right, borderWidth:getComputedStyle(element).borderRightWidth, color:getComputedStyle(thumb).backgroundColor, trackColor: getComputedStyle(element).backgroundColor, theme: document.documentElement.dataset.theme, standardColor:getComputedStyle(element).getPropertyValue('--scrollbar-thumb').trim() };
  });
  expect(width).toBeGreaterThanOrEqual(24);
  expect(thumbWidth).toBeGreaterThanOrEqual(24);
  expect(thumbHeight).toBeGreaterThanOrEqual(44);
  expect(rightGap).toBeCloseTo(0, 1);
  expect(borderWidth).toBe('0px');
  expect(color).toBe(theme === 'light' ? 'rgb(90, 61, 138)' : 'rgb(139, 111, 196)');
  expect(standardColor.toLowerCase()).toBe(theme === 'light' ? '#5a3d8a' : '#8b6fc4');
  expect(trackColor).toBe(theme === 'light' ? 'rgb(201, 184, 232)' : 'rgb(30, 16, 51)');
  const luminance = (rgb: string) => (rgb.match(/\d+/g) ?? []).map(Number).map(v => {
    const n = v / 255;
    return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  }).reduce((total, v, i) => total + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const a = luminance(color), b = luminance(trackColor);
  expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(3);
}

async function touchDragToBottom(page: Page, trackSelector: string, listSelector: string) {
  const track = page.locator(trackSelector);
  const grip = track.locator('.retro-scrollbar-thumb');
  const t = (await track.boundingBox())!;
  const g = (await grip.boundingBox())!;
  const x = g.x + g.width / 2;
  const y = g.y + g.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
  for (let i=1;i<=5;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+(t.y+t.height - 1-y)*i/5}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(() => page.locator(listSelector).evaluate(el => el.scrollHeight-el.clientHeight-el.scrollTop)).toBeLessThanOrEqual(2);
  await expect(track).toHaveAttribute('aria-valuenow','100');
  await cdp.detach();
}

test('the picker and long battle log share one visible touch-draggable scrollbar', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ isMobile:true, hasTouch:true, viewport:{width:390,height:844}, reducedMotion:'reduce', storageState:{cookies:[],origins:[{origin:baseURL!,localStorage:[{name:'critterwave-intro-seen',value:'1'}]}]} });
  try {
    const page = await context.newPage();
    await page.goto(baseURL!);
    await expect(page.getByRole('heading',{name:'Which critter are you?'})).toBeVisible();
    await expectScrollbar(page, PICKER_TRACK);
    await touchDragToBottom(page, PICKER_TRACK, PICKER);
    // Reach a real long log by playing the localhost-only full campaign simulation.
    await page.goto(`${baseURL}/?debug=win-log`);
    await expect(page.locator('#game-over-tag')).toHaveText('YOU WIN!', {timeout:15000});
    await expect(page.locator('#game-over')).toBeVisible();
    await expect(page.locator(LOG_TRACK)).toBeHidden();
    await page.getByText('Battle Log',{exact:true}).click();
    await expectScrollbar(page, LOG_TRACK);
    await expect(page.locator(LOG)).toContainText('WAVE 30');
    await touchDragToBottom(page, LOG_TRACK, LOG);
    const track = page.locator(LOG_TRACK);
    await track.focus();
    await page.keyboard.press('Home');
    await expect(track).toHaveAttribute('aria-valuenow','0');
    await page.keyboard.press('PageDown');
    await expect.poll(() => page.locator(LOG).evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    await page.getByText('Battle Log',{exact:true}).click();
    await expect(track).toBeHidden();
  } finally { await context.close(); }
});

test('game-over scrollbar follows mouse, wheel, keyboard, and matches the light-theme palette', async ({ page }) => {
  await page.setViewportSize({width:749,height:593});
  await page.goto('/?debug=lose-log');
  await expect(page.locator('#game-over')).toBeVisible({timeout:15000});
  await expect(page.locator('#game-over-tag')).toHaveText('GAME OVER');
  await page.getByText('Battle Log',{exact:true}).click();
  await expectScrollbar(page, LOG_TRACK);
  const track = page.locator(LOG_TRACK), thumb = track.locator('.retro-scrollbar-thumb');
  const t = (await track.boundingBox())!, g=(await thumb.boundingBox())!;
  await page.mouse.move(g.x + g.width/2,g.y + g.height/2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width/2,t.y+t.height-1,{steps:5});
  await page.mouse.up();
  await expect(track).toHaveAttribute('aria-valuenow','100');
  await track.focus(); await page.keyboard.press('Home');
  await expect(track).toHaveAttribute('aria-valuenow','0');
  await page.locator(LOG).hover(); await page.mouse.wheel(0,140);
  await expect.poll(() => page.locator(LOG).evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  // The palette token remains shared in both themes, including when the device preference flips.
  await page.locator('html').evaluate(el => el.setAttribute('data-theme','light'));
  await expectScrollbar(page, LOG_TRACK);
});

test('short desktop windows retain normal section sizes and scroll the page to reveal all controls', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:830,height:800});
  await startFreshRun(page);
  await page.getByRole('button',{name:'Dance',exact:true}).click();
  await expect(page.locator('#battle-text .battle-foe')).toBeVisible();
  const dimensions=()=>page.evaluate(() => {
    const box=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
    const frame=box('.playfield'), hud=box('.hud'), wave=box('#wave-banner');
    const buttons=['#cmd-attack','#cmd-heal','#cmd-dance','#cmd-run'].map(box);
    return {
      fits:wave.top >= hud.top && wave.bottom <= hud.bottom && buttons.every(btn => btn.bottom <= frame.bottom + 1 && btn.top >= frame.top),
      heights:['.title-bar','.hud','.battle-stage','.action-panel','.command-menu','.records-bar'].map(s=>box(s).height),
      buttonHeights:buttons.map(b=>b.height),
      pageScroll:document.documentElement.scrollHeight-innerHeight,
    };
  });
  await expect(page.locator("#game-shell-scrollbar")).toHaveCount(0);
  await expect(page.locator("html")).toHaveCSS("scrollbar-width", "auto");
  await expect(page.locator("html")).toHaveCSS("scrollbar-color", "auto");
  for (const width of [749, 830, 1280]) {
    await page.setViewportSize({width,height:900});
    const base=await dimensions();
    for(const height of [615,593,440,360]) {
      await page.setViewportSize({width,height});
      const result=await dimensions();
      expect(result.fits,`${width}x${height} HUD and buttons are contained`).toBeTruthy();
      expect(result.heights).toEqual(base.heights);
      expect(result.buttonHeights).toEqual(base.buttonHeights);
      expect(result.pageScroll,`${width}x${height} page has scroll fallback`).toBeGreaterThan(0);
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeInViewport();
      await page.evaluate(()=>window.scrollTo(0,0));
    }
  }
});


test("Help and Settings use the same touch target when their panels overflow", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce", storageState: { cookies: [], origins: [{ origin: baseURL!, localStorage: [{ name: "critterwave-intro-seen", value: "1" }] }] } });
  try {
    const page = await context.newPage();
    await startFreshRun(page);
    for (const { button, panel, close } of [
      { button: "How to play", panel: "#help-panel", close: "Close help" },
      { button: "Settings", panel: "#settings-panel", close: "Close settings" },
    ]) {
      await page.setViewportSize({ width: 390, height: 844 });
      const opener = page.getByRole("button", { name: button, exact: true });
      await opener.click();
      const selector = panel + "-scrollbar";
      await expect(page.locator(selector)).toBeHidden();
      await page.setViewportSize({ width: 320, height: 390 });
      await expectScrollbar(page, selector);
      const track = page.locator(selector);
      await expect(track).toHaveAttribute("aria-controls", panel.slice(1));
      const closeButton = page.getByRole("button", { name: close, exact: true });
      const header = await closeButton.boundingBox();
      const bounds = (await track.boundingBox())!;
      expect(await page.locator(panel).evaluate(el => parseFloat(getComputedStyle(el).paddingInlineEnd))).toBeGreaterThanOrEqual(36);
      expect(bounds.x - (header!.x + header!.width)).toBeGreaterThanOrEqual(11.9);
      if (panel === "#settings-panel") {
        const edges = await page.locator(panel).evaluate(el => {
          const path = el.querySelector<SVGGraphicsElement>(".help-close svg path")!;
          const box = path.getBBox();
          const right = new DOMPoint(box.x + box.width, box.y).matrixTransform(path.getScreenCTM()!).x;
          const label = el.querySelector(".motion-choice.motion-device")!;
          const range = document.createRange();
          range.selectNodeContents(label.lastChild!);
          const device = range.getBoundingClientRect().right;
          return { right, device };
        });
        expect(edges.right + 1).toBeGreaterThanOrEqual(edges.device);
      }
      expect(bounds.y).toBeLessThan(header!.y);
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height - 2);
      await expect.poll(() => page.locator(panel).evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);
      await expect(track).toBeVisible();
      expect((await closeButton.boundingBox())!.y).toBeLessThan(header!.y);
      await track.focus();
      await page.keyboard.press("Home");
      await expect(track).toHaveAttribute("aria-valuenow", "0");
      await touchDragToBottom(page, selector, panel);
      await page.keyboard.press("Escape");
      await expect(track).toBeHidden();
      await expect(opener).toBeFocused();
    }
  } finally { await context.close(); }
});


test("a short itch-style embed uses native document scrolling without shrinking the game", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 830, height: 900 });
  await page.route("**/scroll-test.html", route => route.fulfill({
    contentType: "text/html",
    body: '<html><body style="margin:0"><iframe scrolling="auto" style="display:block;border:0;width:100vw;height:100vh" src="/"></iframe></body></html>',
  }));
  await page.goto(baseURL + "/scroll-test.html");
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Which critter are you?" }).waitFor();
  await frame.locator(".emoji-pick").first().click();
  await frame.getByLabel("Name").fill("Test Critter");
  await frame.getByRole("button", { name: "Fight!" }).click();
  const shell = frame.locator(".game-shell");
  const html = frame.locator("html");
  const dimensions = () => shell.evaluate(el => ({
    width: el.getBoundingClientRect().width,
    heights: [".title-bar", ".hud", ".battle-stage", ".action-panel", ".records-bar"].map(s => el.querySelector(s)!.getBoundingClientRect().height),
  }));
  const base = await dimensions();
  await page.setViewportSize({ width: 830, height: 440 });
  await expect(frame.getByRole("scrollbar", { name: "Game scroll position" })).toHaveCount(0);
  await expect(shell).toHaveCSS("overflow-y", "visible");
  await expect(html).toHaveCSS("scrollbar-width", "auto");
  await expect(html).toHaveCSS("scrollbar-color", "auto");
  expect((await dimensions()).heights).toEqual(base.heights);
  await expect.poll(() => html.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
  await expect.poll(() => shell.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  await html.evaluate(el => el.ownerDocument.defaultView!.scrollTo(0, el.scrollHeight));
  await expect(frame.getByRole("button", { name: "New Run" })).toBeInViewport();
  await expect(frame.getByRole("button", { name: "Run", exact: true })).toBeInViewport();
  await expect.poll(() => html.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
});
