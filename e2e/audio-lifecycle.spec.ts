import { expect, test } from "@playwright/test";

test("music pauses while hidden, resumes at the same volume, and stays off if muted", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = AudioContext.prototype;
    const createOscillator = proto.createOscillator;
    let notes = 0;
    let context: AudioContext | undefined;
    let hidden = false;
    proto.createOscillator = function () {
      context = this;
      notes += 1;
      return createOscillator.call(this);
    };
    Object.defineProperty(document, "hidden", { get: () => hidden });
    window.addEventListener("test-hide", () => {
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    window.addEventListener("test-show", () => {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    window.addEventListener("test-read-audio", () => {
      document.documentElement.dataset.testState = context?.state;
      document.documentElement.dataset.testTime = String(context?.currentTime);
      document.documentElement.dataset.testNotes = String(notes);
    });
  });

  const state = () => page.evaluate(() => {
    window.dispatchEvent(new Event("test-read-audio"));
    const { testState, testTime, testNotes } = document.documentElement.dataset;
    return { state: testState, time: Number(testTime), notes: Number(testNotes) };
  });
  const visibility = (action: "hide" | "show") => page.evaluate(
    (name) => window.dispatchEvent(new Event(name)),
    `test-${action}`,
  );
  await page.goto("/");
  await page.locator(".emoji-pick").first().click();
  await page.getByRole("textbox", { name: "Name" }).fill("Moonberry");
  await page.getByRole("button", { name: "Fight!" }).click();
  await expect(page.getByRole("button", { name: "Attack" })).toBeEnabled();
  const sound = page.locator("details").filter({ has: page.locator("#music-level-btn") });
  const music = page.getByRole("button", { name: /Music:/ });
  // High → Off → Low, to verify a non-default setting survives.
  await sound.locator("summary").click();
  await expect(music).toContainText("Music: High");
  await music.click();
  await music.click();
  await expect(music).toContainText("Music: Low");
  await expect.poll(async () => (await state()).notes).toBeGreaterThan(0);

  await visibility("hide");
  await expect.poll(async () => (await state()).state).toBe("suspended");
  const paused = await state();
  await page.waitForTimeout(400);
  expect(await state()).toEqual(paused);

  await visibility("show");
  await expect.poll(async () => (await state()).state).toBe("running");
  await expect.poll(async () => (await state()).notes).toBeGreaterThan(paused.notes);
  await expect(music).toContainText("Music: Low");

  // Low → Medium → High → Off.
  await music.click();
  await music.click();
  await music.click();
  await expect(music).toContainText("Music: Off");
  await visibility("hide");
  await visibility("show");
  await expect.poll(async () => (await state()).state).toBe("running");
  const muted = await state();
  await page.waitForTimeout(400);
  expect((await state()).notes).toBe(muted.notes);
  await expect(music).toContainText("Music: Off");
});
