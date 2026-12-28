import { test, expect, type Locator } from "@playwright/test";
import { readFileSync } from "node:fs";
import { INTRO_SEEN_KEY, STORAGE_KEY } from "../src/game/storage-keys.js";

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(({ page }) => {
  page.on("console", message => { if (message.type() === "error") console.error(message.text()); });
});

test("first visit requires Play, leaves title and picker silent and then starts music", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = AudioContext.prototype;
    const oscillator = proto.createOscillator;
    let notes = 0;
    proto.createOscillator = function () {
      document.documentElement.dataset.audioNotes = String(++notes);
      return oscillator.call(this);
    };
  });
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play", exact: true });
  const picker = page.getByRole("heading", { name: "Which critter are you?" });
  await expect(page.locator("#title-screen-wordmark")).toBeVisible({ timeout: 10_000 });
  await expect(picker).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute("data-audio-notes", /.+/);
  await expect(play).toHaveCSS("animation-name", "play-glow");
  await expect(play).toHaveCSS("animation-iteration-count", "2");
  await expect(play).toHaveCSS("animation-duration", "2s");
  await page.evaluate(() => document.fonts.ready);
  const playAt = async (time: number) => {
    await play.evaluate((button, time) => {
      const glow = button.getAnimations()[0]!;
      glow.pause();
      glow.currentTime = time;
    }, time);
    return (await play.screenshot()).toString("base64");
  };
  const rest = await playAt(0);
  const peak = await playAt(1000);
  const amberPixels = await page.evaluate(async ([rest,peak]) => {
    const decode = async (data: string) => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas=document.createElement("canvas");
      canvas.width=image.width;
      canvas.height=image.height;
      const context=canvas.getContext("2d")!;
      context.drawImage(image,0,0);
      return context.getImageData(0,0,canvas.width,canvas.height).data;
    };
    const [a,b] = await Promise.all([decode(rest!), decode(peak!)]);
    let count=0;
    for(let i=0;i<a.length;i+=4){
      if(b[i]!-a[i]!>12 && b[i+1]!-a[i+1]!>6 && b[i]!>b[i+2]!+20)count++;
    }
    return count;
  },[rest,peak]);
  expect(amberPixels).toBeGreaterThan(100);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(play).toHaveCSS("animation-name", "none");
  await expect(play).toHaveCSS("opacity", "1");
  await expect(play).not.toHaveCSS("text-shadow", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(play).toHaveCSS("animation-name", "play-glow");
  await page.keyboard.press("Tab");
  await expect(play).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(picker).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
  await page.waitForTimeout(400);
  await expect(page.locator("html")).not.toHaveAttribute("data-audio-notes", /.+/);
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("button", { name: "Fight!" }).click();
  await expect(page.getByRole("button", { name: "Attack" })).toBeEnabled();
  await expect(page.locator("html")).toHaveAttribute("data-audio-notes", /[1-9]/);
  const save = await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
  expect(save).toContain("Test Critter");
  await page.reload();
  await expect(play).toBeHidden();
  await expect(page.getByRole("button", { name: "Attack" })).toBeEnabled();
  expect(await page.evaluate(key => localStorage.getItem(key), INTRO_SEEN_KEY)).toBe("1");
  expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toContain("Test Critter");
  await page.keyboard.press("Shift");
  await expect(page.locator("html")).toHaveAttribute("data-audio-notes", /[1-9]/);

  // Simulate a saved run from before this feature existed.
  const existing = await page.evaluate(({intro,save}) => {
    localStorage.removeItem(intro);
    const snapshot=localStorage.getItem(save);
    sessionStorage.setItem("critterwave-skip-exit-flush","1");
    return snapshot;
  }, {intro:INTRO_SEEN_KEY,save:STORAGE_KEY});
  await page.reload();
  await expect(play).toBeVisible();
  expect(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY)).toBe(existing);
  await play.click();
  await expect(page.getByRole("button", { name: "Attack" })).toBeEnabled();
  await expect(page.locator("#hero-name")).toContainText(/test critter/i);
  await expect(page.locator("html")).toHaveAttribute("data-audio-notes", /[1-9]/);
});

test("studio credit stays clear of Play and the system navigation safe area", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const credit = page.getByText("A Bunhouse Labs Game", { exact: true });
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(credit).toBeVisible();
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    const before = (await credit.boundingBox())!;
    const playBounds = (await play.boundingBox())!;
    expect(before.y).toBeGreaterThan(playBounds.y + playBounds.height);
    const bottomGap = viewport.height - (before.y + before.height);
    if (viewport.width <= 650) {
      // An embedded mobile fullscreen player can crop 48px without reporting an inset.
      expect(bottomGap).toBeGreaterThanOrEqual(72);
      expect(bottomGap - 48).toBeGreaterThanOrEqual(24);
    } else {
      // Preserve the existing desktop credit placement.
      expect(bottomGap).toBeCloseTo(viewport.height * 0.054, 0);
    }
    expect(before.x).toBeGreaterThanOrEqual(0);
    expect(before.x + before.width).toBeLessThanOrEqual(viewport.width);
    await credit.evaluate(el => (el as HTMLElement).style.setProperty("--title-safe-bottom", "48px"));
    const after = (await credit.boundingBox())!;
    expect(before.y - after.y).toBeCloseTo(48, 0);
    expect(after.y).toBeGreaterThan(playBounds.y + playBounds.height);
    await credit.evaluate(el => (el as HTMLElement).style.removeProperty("--title-safe-bottom"));
  }
  await play.click();
  await expect(credit).toBeHidden();
  await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeVisible();
});

test("mobile rotates safely and Play opens the picker", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 844, height: 390 } });
  const page = await context.newPage();
  await page.goto(baseURL!);
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(page.getByText("Rotate your device to portrait.")).toBeVisible();
  await expect(play).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(play).toBeVisible();
  for (const width of [320, 360, 390, 430, 558, 650]) {
    await page.setViewportSize({ width, height: 844 });
    const wordmark = await page.locator("#title-screen-wordmark").evaluate(async (el) => {
      await document.fonts.ready;
      const style = getComputedStyle(el);
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      context.font = `${style.fontSize} ${style.fontFamily}`;
      context.letterSpacing = style.letterSpacing;
      const ink = context.measureText(el.textContent!.toUpperCase());
      const bounds = el.getBoundingClientRect();
      return { ink: ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight, left: bounds.left, right: bounds.right };
    });
    expect(wordmark.ink / width, JSON.stringify({width,...wordmark})).toBeGreaterThanOrEqual(0.81);
    expect(wordmark.ink / width, JSON.stringify({width,...wordmark})).toBeLessThanOrEqual(0.85);
    expect(wordmark.left).toBeGreaterThan(5);
    expect(wordmark.right).toBeLessThan(width - 5);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const pixels = await page.screenshot();
  const logo = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const {data: rgba} = context.getImageData(0, 0, canvas.width, canvas.height);
    let left = canvas.width, right = 0;
    for (let i=0; i<rgba.length; i+=4) {
      if (rgba[i]! > 175 && rgba[i+1]! > 145 && rgba[i+2]! < 115) {
        const x = (i/4) % canvas.width;
        left = Math.min(x,left);
        right = Math.max(x,right);
      }
    }
    return { left, right, width: canvas.width };
  }, pixels.toString("base64"));
  expect((logo.right-logo.left+1)/logo.width, JSON.stringify(logo)).toBeGreaterThan(0.79);
  expect((logo.right-logo.left+1)/logo.width, JSON.stringify(logo)).toBeLessThan(0.86);
  expect(Math.abs(logo.left - (logo.width - 1 - logo.right)),JSON.stringify(logo)).toBeLessThanOrEqual(3);
  await play.tap();
  await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeVisible();
  await context.close();
});

test("title appears and accepts Play while the game module is still downloading", async ({ page }) => {
  let resumeDownload!: () => void;
  const download = new Promise<void>(resolve => { resumeDownload = resolve; });
  let markRequested!: () => void;
  const requested = new Promise<void>(resolve => { markRequested = resolve; });
  await page.route("**/js/game/app.js", async route => {
    markRequested();
    await download;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await requested;
    const play = page.locator("#title-screen-play");
    await expect(play).toBeVisible();
    await expect(page.locator("#title-screen-wordmark")).toBeVisible();
    await play.click();
    await expect(play).toBeDisabled();
    const loading = page.getByText("LOADING CRITTERS");
    await expect(loading).toBeVisible();
    await expect(play).toBeHidden();
    await expect(page.locator("#title-screen-wordmark")).toBeHidden();
    await expect(loading).toHaveCSS("background-color", "rgb(20, 13, 32)");
    await expect(loading).toHaveCSS("flex-direction", "column");
    await expect(loading.locator(".transition-critter")).toHaveText("⏳");
    await expect(loading.locator(".transition-critter")).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
    const playFont = await play.evaluate(el=>[getComputedStyle(el).fontFamily,getComputedStyle(el).fontSize]);
    await expect(loading).toHaveCSS("font-family",playFont[0]!);
    await expect(loading).toHaveCSS("font-size",playFont[1]!);
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:740});
      const bounds = (await loading.boundingBox())!;
      expect(bounds).toEqual({ x: 0, y: 0, width, height: 740 });
      expect(await loading.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeHidden();
    expect(await page.evaluate(key => localStorage.getItem(key), INTRO_SEEN_KEY)).toBeNull();
    resumeDownload();
    await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeVisible();
    await expect(play).toBeHidden();
    await expect(page.getByText("LOADING CRITTERS")).toBeHidden();
    expect(await page.evaluate(key => localStorage.getItem(key), INTRO_SEEN_KEY)).toBe("1");
  } finally { resumeDownload(); }
});

test("a failed first-load module leaves a retryable title, not a blank screen", async ({ page }) => {
  await page.route("**/js/game/app.js", route=>route.abort());
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Play",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("Couldn’t load the game.");
  expect(await page.evaluate(key=>localStorage.getItem(key),INTRO_SEEN_KEY)).toBeNull();
  await page.unroute("**/js/game/app.js");
  await page.getByRole("button",{name:"Retry"}).click();
  await expect(page.getByRole("button",{name:"Play",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Which critter are you?"})).toBeVisible();
});

test("arena loading status is shown only during a delayed Fight transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const audio = AudioContext.prototype;
    const nativeResume = audio.resume;
    const nativeState = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "state")!.get!;
    let release!: () => void;
    const pending = new Promise<void>(resolve=>{ release=resolve; });
    let held = true;
    Object.defineProperty(audio, "state", { get() { return held?"suspended":nativeState.call(this); } });
    audio.resume = async function () { await pending; return nativeResume.call(this); };
    window.addEventListener("release-test-audio",()=>{ held=false;release(); },{once:true});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"Play",exact:true}).click();
  await expect(page.getByText("LOADING CRITTERS")).toBeHidden();
  await expect(page.getByText("ENTERING ARENA")).toBeHidden();
  const picker=page.locator("#character-setup");
  const fight=page.getByRole("button",{name:"Fight!"});
  await expect(picker).toHaveCSS("background-color","rgb(20, 13, 32)");
  await expect(fight).toHaveCSS("background-color","rgb(26, 15, 46)");
  await expect(fight).toHaveCSS("border-top-color","rgb(253, 224, 71)");
  await fight.focus();
  await expect(fight).toBeFocused();
  await fight.hover();
  await expect(fight).toHaveCSS("background-color","rgb(42, 24, 72)");
  await page.mouse.move(1,1);
  await page.evaluate(()=>{document.documentElement.dataset.theme="light";});
  await expect(picker).toHaveCSS("background-color","rgb(248, 240, 255)");
  await expect(fight).not.toHaveCSS("background-color",/rgba\(|transparent|\//);
  await page.setViewportSize({width:1280,height:810});
  await page.evaluate(()=>{document.documentElement.dataset.theme="dark";});
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox",{name:"Name"}).fill("Test Critter");
  await page.mouse.move(1,1);
  const selected = page.locator(".emoji-pick.selected");
  for (const theme of ["dark", "light", "dark"]) {
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    const panelColor = await picker.locator(".setup-panel").evaluate(el => getComputedStyle(el).backgroundColor);
    expect(panelColor).toBe(theme === "dark" ? "rgb(45, 27, 78)" : "rgb(221, 208, 245)");
    await expect(selected).toHaveCSS("background-color", panelColor);
    const border = theme === "dark" ? "rgb(253, 224, 71)" : await picker.locator(".setup-panel").evaluate(el => getComputedStyle(el).borderTopColor);
    await expect(selected).toHaveCSS("border-top-color", border);
  }
  await expect(fight).toHaveClass(/cmd-start-ready/);
  await expect(fight).toHaveCSS("background-color","rgb(30, 16, 51)");
  await expect(fight).toHaveCSS("border-top-color","rgb(253, 224, 71)");
  await fight.click();
  const waiting=page.getByText("ENTERING ARENA");
  await expect(waiting).toBeVisible();
  await expect(waiting).toHaveCSS("background-color","rgb(20, 13, 32)");
  await expect(waiting).toHaveCSS("flex-direction", "column");
  await expect(page.getByRole("heading", { name: "Which critter are you?" })).toBeHidden();
  await expect(waiting.locator(".transition-critter")).toHaveText("⏳");
  const play=page.locator("#title-screen-play");
  const playFont=await play.evaluate(el=>[getComputedStyle(el).fontFamily,getComputedStyle(el).fontSize]);
  await expect(waiting).toHaveCSS("font-family",playFont[0]!);
  await expect(waiting).toHaveCSS("font-size",playFont[1]!);
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:740});
    const bounds = (await waiting.boundingBox())!;
    expect(bounds.x).toBe(0);
    expect(bounds.width).toBe(width);
    expect(bounds.height).toBe(740);
    const textFits = await waiting.evaluate(el=>el.scrollWidth<=el.clientWidth);
    expect(textFits).toBe(true);
  }
  await expect(waiting.locator(".transition-critter")).toHaveCSS("animation-name","none");
  await expect(fight).toBeHidden();
  await expect(page.locator("#setup-start-btn")).toBeDisabled();
  await page.evaluate(()=>window.dispatchEvent(new Event("release-test-audio")));
  await expect(page.getByRole("button",{name:"Attack"})).toBeEnabled();
  await expect(waiting).toBeHidden();
});

test("tutorial highlights pulse twice, stay visible and honor Reduced Motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion:"no-preference" });
  await page.goto("/");
  await page.getByRole("button",{name:"Play",exact:true}).click();
  const fight = page.getByRole("button",{name:"Fight!"});
  const name = page.getByRole("textbox",{name:"Name"});
  await fight.click();
  await expect(name).toHaveAttribute("aria-invalid","true");
  await expect(name).toHaveCSS("animation-iteration-count","2");
  await expect(name).toHaveCSS("animation-duration","2s");
  await name.evaluate(el=>{const a=el.getAnimations().find(a=>a instanceof CSSAnimation)!;a.finish();});
  await fight.click();
  expect(await name.evaluate(el=>el.getAnimations().some(a=>a instanceof CSSAnimation && a.playState==="running"))).toBe(false);
  await expect(name).not.toHaveCSS("box-shadow","none");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(name).toHaveCSS("animation-name","none");
  await expect(name).not.toHaveCSS("box-shadow","none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.locator(".emoji-pick").first().click();
  await name.fill("Test Critter");
  await fight.click();
  const attack=page.getByRole("button",{name:"Attack"});
  await expect(attack).toHaveAttribute("data-combat-hint","on");
  await expect(attack).toHaveCSS("animation-iteration-count","2");
  await expect(attack).toHaveCSS("animation-duration","2s");
  await attack.evaluate(el=>{const a=el.getAnimations().find(a=>a instanceof CSSAnimation)!;a.finish();});
  await expect(attack).not.toHaveCSS("box-shadow","none");
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(attack).toHaveCSS("animation-name","none");
  await expect(attack).not.toHaveCSS("box-shadow","none");
});

for (const scenario of [
  { name: "desktop motion", reducedMotion: "no-preference", width: 1280, motion: null },
  { name: "desktop reduced motion", reducedMotion: "reduce", width: 1280, motion: null },
  { name: "mobile reduced motion", reducedMotion: "reduce", width: 390, motion: null },
  { name: "explicit Off despite device motion", reducedMotion: "no-preference", width: 390, motion: "off" },
  { name: "explicit On despite device reduce", reducedMotion: "reduce", width: 390, motion: "on" },
] as const) {
  test(`battle feedback and turn progression with ${scenario.name}`, async ({ page }) => {
    await page.setViewportSize({ width: scenario.width, height: 810 });
    await page.emulateMedia({ reducedMotion: scenario.reducedMotion });
    const reduced = scenario.motion === "off" || (scenario.motion === null && scenario.reducedMotion === "reduce");
    if (scenario.motion) await page.addInitScript(value => localStorage.setItem("critterwave-motion", value), scenario.motion);
    await page.goto("/");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.locator(".emoji-pick").first().click();
    await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
    await page.getByRole("button", { name: "Fight!" }).click();
    const attack = page.getByRole("button", { name: "Attack", exact: true });
    const foeHp = page.locator("#foe-hp-text");
    const before = await foeHp.textContent();
    await attack.click();
    const feedback = await page.locator("#battle-stage").evaluate(stage => {
      const sprite = stage.querySelector(".hero-lunge")!;
      const pop = stage.querySelector(".damage-pop")!;
      const mark = stage.querySelector(".hit-mark-active, .hit-mark-active-kill")!;
      return {
        spriteAnimation: getComputedStyle(sprite).animationName,
        popAnimation: getComputedStyle(pop).animationName,
        pop: pop.textContent,
        popDisplay: getComputedStyle(pop).display,
        markOpacity: getComputedStyle(mark).opacity,
        hpTransition: getComputedStyle(stage.querySelector(".foe-hp")!).transitionDuration,
      };
    });
    expect(feedback.spriteAnimation).toBe(reduced ? "none" : "hero-lunge");
    expect(feedback.popAnimation).toBe(reduced ? "none" : "damage-float");
    expect(feedback.pop).toMatch(/^-\d+/);
    expect(feedback.popDisplay === "none").toBe(reduced);
    await expect(page.locator("#battle-text")).toContainText(`${feedback.pop!.slice(1)} damage`);
    expect(feedback.hpTransition).toBe(reduced ? "0s" : "0.2s");
    if (reduced) expect(feedback.markOpacity).toBe("1");
    await expect(foeHp).not.toHaveText(before!);
    await expect(page.locator(".foe-lunge")).toBeAttached();
    await expect(attack).toBeEnabled();
    const run = page.getByRole("button", { name: "Run", exact: true });
    const foe = page.locator("#foe-name");
    const priorFoe = await foe.textContent();
    await run.click();
    await expect(foe).not.toHaveText(priorFoe!);
    await expect(attack).toBeEnabled();
  });
}


async function expectOpaqueDialog(overlay: Locator, panelSelector: string) {
  await expect(overlay).toHaveCSS("backdrop-filter", "none");
  const png = await overlay.screenshot({ animations: "disabled", scale: "css" });
  const result = await overlay.evaluate(async (el, { source, panelSelector }) => {
    const picture = new Image();
    picture.src = "data:image/png;base64," + source;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(picture, 0, 0);
    const panel = el.querySelector(panelSelector)!;
    const panelBounds = panel.getBoundingClientRect();
    const edge = [...ctx.getImageData(2, 2, 1, 1).data];
    const panelPixel = [...ctx.getImageData(Math.ceil(panelBounds.left + 5), Math.ceil(panelBounds.top + 5), 1, 1).data];
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = getComputedStyle(panel).backgroundColor;
    ctx.fillRect(1, 0, 1, 1);
    return { edge, panelPixel, bg: [...ctx.getImageData(0, 0, 1, 1).data], panelBg: [...ctx.getImageData(1, 0, 1, 1).data] };
  }, { source: png.toString("base64"), panelSelector });
  expect(result.edge).toEqual(result.bg);
  expect(result.panelPixel).toEqual(result.panelBg);
  expect(result.bg[3]).toBe(255);
  expect(result.panelBg[3]).toBe(255);
}

test("separate help and settings, radio controls, keyboard focus and responsive motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
  await page.getByRole("button", { name: "Fight!" }).click();
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(page.locator("#help-panel .help-section-title")).toHaveCount(3);
  await expect(page.locator("#help-panel")).toContainText("Escape the current foe, regain a little HP, lose HYPE, and face a new foe.");
  await expect(page.getByRole("link", { name: "Feedback & questions" })).toBeVisible();
  await expect(page.getByRole("link", { name: "More from Bunhouse Labs" })).toHaveAttribute("href", "https://bunhouselabs.com/");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "How to play" })).toBeFocused();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const group = page.getByRole("group", { name: "Motion:" });
  const on = group.getByRole("radio", { name: "Motion On", exact: true });
  const off = group.getByRole("radio", { name: "Motion Off", exact: true });
  const device = group.getByRole("radio", { name: "Motion Device", exact: true });
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator("#settings-panel")).toBeVisible();
    expect(await page.locator("#settings-panel").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await expect(device).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.locator('input[name="game-theme"]:checked')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(device).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(on).toBeChecked();
  await expect(page.locator("html")).not.toHaveAttribute("data-reduced-motion", "");
  await page.reload();
  await expect(on).toBeChecked();
  await off.check();
  await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "");
  await device.check();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).not.toHaveAttribute("data-reduced-motion", "");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeFocused();
});

test("the restart icon opens the existing New Run confirmation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
  await page.getByRole("button", { name: "Fight!" }).click();
  await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeEnabled();
  const menu = page.getByRole("button", { name: "New Run", exact: true });
  await expect(menu.locator("svg")).toBeVisible();
  const iconColorsMatch = () => page.evaluate(() => getComputedStyle(document.getElementById("quit-btn")!).color === getComputedStyle(document.getElementById("help-btn")!).color);
  await expect.poll(iconColorsMatch).toBe(true);
  await menu.click();
  const dialog = page.getByRole("dialog", { name: "Start a new run?" });
  await expect(dialog).toBeVisible();
  await expectOpaqueDialog(dialog, "#confirm-panel");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator('input[name="game-theme"][value="light"]').check();
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect.poll(iconColorsMatch).toBe(true);
  await menu.click();
  await expectOpaqueDialog(dialog, "#confirm-panel");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeEnabled();
});


test("Help fits typical phones without scrolling, and scrolls on short windows", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
  await page.getByRole("button", { name: "Fight!" }).click();
  await page.getByRole("button", { name: "How to play" }).click();
  const panel = page.locator("#help-panel");
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const versionLabel = panel.locator(".help-version");
  await expect(versionLabel).toHaveText(`Version ${version}`);
  await expect(versionLabel).toHaveCSS("text-align", "right");
  const dimensions = () => panel.evaluate(async el => {
    await document.fonts.ready;
    const bounds = el.getBoundingClientRect();
    return { top: bounds.top, bottom: bounds.bottom, overflow: el.scrollHeight - el.clientHeight };
  });
  for (const [width, height] of [[390, 844], [360, 780], [375, 667]]) {
    await page.setViewportSize({ width: width!, height: height! });
    const size = await dimensions();
    expect(size.top).toBeGreaterThanOrEqual(16);
    expect(size.bottom).toBeLessThanOrEqual(height! - 16);
    expect(size.overflow, `Help overflow at ${width}×${height}`).toBeLessThanOrEqual(1);
    await expect(versionLabel).toBeInViewport();
  }
  await page.setViewportSize({ width: 390, height: 440 });
  expect((await dimensions()).overflow).toBeGreaterThan(1);
  for (const name of ["Feedback & questions", "Privacy policy", "More from Bunhouse Labs"]) {
    const link = panel.getByRole("link", { name, exact: true });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
  }
  await versionLabel.scrollIntoViewIfNeeded();
  await expect(versionLabel).toBeInViewport();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(panel).toHaveCSS("max-height", "612px");
});

test("title, battle and Help respect system insets", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => {
    for (const [edge, value] of [["top", "42px"], ["bottom", "24px"], ["left", "8px"], ["right", "8px"]]) {
      document.documentElement.style.setProperty(`--safe-${edge}`, value);
    }
  });
  const title = page.locator("#title-screen-wordmark");
  const credit = page.locator(".title-screen-credit");
  await expect(title).toBeVisible();
  expect((await title.boundingBox())!.y).toBeGreaterThanOrEqual(42);
  const creditBox = (await credit.boundingBox())!;
  expect(creditBox.y + creditBox.height).toBeLessThanOrEqual(756);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox", { name: "Name" }).fill("Test Critter");
  await page.getByRole("button", { name: "Fight!" }).click();
  await expect(page.getByRole("button", { name: "Attack", exact: true })).toBeEnabled();
  expect((await page.locator(".title-bar").boundingBox())!.y).toBeGreaterThanOrEqual(42);
  await page.getByRole("button", { name: "How to play" }).click();
  const panel = page.locator("#help-panel");
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.y).toBeGreaterThanOrEqual(42);
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(756);
  const feedback = page.getByRole("link", { name: "Feedback & questions" });
  await expect(feedback).toBeVisible();
  await expect(feedback).toHaveAttribute("href", /^mailto:bunhouselabs@gmail\.com\?/);
  await expect(feedback).toHaveCSS("text-decoration-line", "none");
  await expect(feedback.locator("svg")).toHaveCSS("color", await page.locator(".help-goal").evaluate(el=>getComputedStyle(el).color));
  await feedback.focus();
  await expect(feedback).toBeFocused();
  await page.getByRole("button", { name: "Close help" }).click();
  await expect(panel).toBeHidden();
});

test("Studio links have exact safe destinations and open external sites without exposing the game", async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.locator('.emoji-pick').first().click();
  await page.getByRole('textbox',{name:'Name'}).fill('Test Critter');
  await page.getByRole('button',{name:'Fight!',exact:true}).click();
  await page.getByRole('button',{name:'How to play'}).click();
  const feedback=page.getByRole('link',{name:'Feedback & questions',exact:true});
  await expect(feedback).toHaveAttribute('href','mailto:bunhouselabs@gmail.com?subject=Critterwave%20feedback%20%26%20questions');
  await context.route('https://bunhouselabs.com/**', route => route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Verified navigation target</title>'}));
  for(const [name,url] of [['More from Bunhouse Labs','https://bunhouselabs.com/'],['Privacy policy','https://bunhouselabs.com/critterwave/privacy/']]){
    const link=page.getByRole('link',{name,exact:true});
    await expect(link).toHaveAttribute('href',url!);
    await expect(link).toHaveAttribute('target','_blank');
    await expect(link).toHaveAttribute('rel','noopener noreferrer');
    const popupPromise=context.waitForEvent('page');
    await link.click();const popup=await popupPromise;
    await popup.waitForURL(url!);
    expect(await popup.evaluate(()=>window.opener===null && document.referrer==='')).toBe(true);
    await popup.close();
    await expect(page.getByRole('dialog',{name:'How to Play'})).toBeVisible();
  }
});
