import { expect, test, type Page } from "@playwright/test";
import { patchSaveSnapshot, reloadAfterSavePatch, readSaveSnapshot } from "./helpers/save.js";
import { clearSave, clickCombatRun, startFreshRun, STORAGE_KEY } from "./helpers/index.js";

  test("attack resolves combat text", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, {
      timeout: 10_000,
    });
  });

  test("heal restores hp in battle log", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Heal" }).click();
    await expect(page.locator("#battle-text")).toContainText(/healed yourself/i, {
      timeout: 10_000,
    });
  });

  test("level 10 Heal uses the 8–12 roll, still caps HP, and still takes a counterattack", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startFreshRun(page);
    const initial = await readSaveSnapshot(page);
    const queue = initial.foeQueueIds as string[];
    const progress = { wave: 28, foeQueueIds: queue.slice(0, 6), deferredFoeIds: queue.slice(6, 73) };
    for (const [startingHp, random, expectedRoll] of [[12, 0, 8], [45, 0.999999, 12]]) {
      await patchSaveSnapshot(page, {
        ...progress,
        player: { hp: startingHp, maxHp: 47 },
        hypeLevel: 0,
        foeHypeLevel: 0,
      });
      await reloadAfterSavePatch(page);
      await expect(page.locator("#wave-banner")).toHaveText("Wave 28 / 30");
      await expect(page.locator("#player-hp-text")).toHaveText(`${startingHp}/47`);
      await page.evaluate((value) => { Math.random = () => value; }, random);
      await page.getByRole("button", { name: "Heal" }).click();
      await expect(page.locator("#battle-text")).toContainText(`You healed yourself for ${expectedRoll} HP.`);
      const counter = (await page.locator("#battle-text").innerText()).match(/hits you for (\d+) damage/);
      expect(counter).not.toBeNull();
      const hp = Math.min(47, startingHp + expectedRoll) - Number(counter![1]);
      await expect(page.locator("#player-hp-text")).toHaveText(`${hp}/47`);
    }
  });

  test("level 10 Run shares the Heal range, caps HP, and does not advance the wave", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startFreshRun(page);
    const initial = await readSaveSnapshot(page);
    const queue = initial.foeQueueIds as string[];
    await patchSaveSnapshot(page, {
      wave: 28,
      foeQueueIds: queue.slice(0, 6),
      deferredFoeIds: queue.slice(6, 73),
    });
    await reloadAfterSavePatch(page);
    for (const [startingHp, random, expectedHp] of [[12, 0, 20], [12, 0.999999, 24], [45, 0.999999, 47]]) {
      await patchSaveSnapshot(page, { player: { hp: startingHp, maxHp: 47 }, hypeLevel: 3 });
      await reloadAfterSavePatch(page);
      await expect(page.locator("#player-hp-text")).toHaveText(`${startingHp}/47`);
      await page.evaluate((value) => { Math.random = () => value; }, random);
      await clickCombatRun(page);
      await expect(page.locator("#battle-text")).toContainText(/run into/i);
      await expect(page.locator("#wave-banner")).toHaveText("Wave 28 / 30");
      await expect(page.locator("#player-hp-text")).toHaveText(`${expectedHp}/47`);
      await expect(page.locator("#player-buff")).toHaveText("HYPE 0/5");
    }
    await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
  });

  test("dance shows player opener and foe reaction", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Dance" }).click();
    await expect(page.locator("#battle-text")).toContainText(/^You /i, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text .battle-line.battle-foe")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("first dance gives player hype only", async ({ page }) => {
    await startFreshRun(page);
    await page.getByRole("button", { name: "Dance" }).click();
    await expect(page.locator("#battle-text .battle-line.battle-player")).toContainText(/\+1 HYPE$/, {
      timeout: 10_000,
    });
    await expect(page.locator("#battle-text .battle-hype-line")).toHaveCount(0);
    await expect(page.locator("#player-buff")).toHaveText("HYPE 1/5");
    await expect(page.locator("#foe-buff")).toHaveText("HYPE 0/5");
  });

  for (const startingHype of [0, 4]) {
    test(`HYPE at ${startingHype} pulses once, with reduced motion respected`, async ({ page }) => {
      for (const motion of ["no-preference", "reduce"] as const) {
        await page.emulateMedia({ reducedMotion: motion });
        await startFreshRun(page);
        if (startingHype === 4) {
          await patchSaveSnapshot(page, { hypeLevel: 4 });
          await reloadAfterSavePatch(page);
        }

        await page.evaluate(() => {
          const events: string[] = [];
          (window as unknown as { hypeAnimations: string[] }).hypeAnimations = events;
          document.querySelector("#player-hype-wrap")!.addEventListener("animationstart", (event) => {
            const animation = event as AnimationEvent;
            if (animation.animationName !== "hype-teach-flash") return;
            const style = getComputedStyle(animation.target as Element);
            events.push(`${style.animationIterationCount}:${style.animationDuration}`);
          });
          Math.random = () => 0;
        });

        await page.getByRole("button", { name: "Dance" }).click();
        await expect(page.locator("#player-buff")).toHaveText(`HYPE ${startingHype + 1}/5`);
        const wrap = page.locator("#player-hype-wrap");
        await expect(wrap).not.toHaveClass(/hype-first-dance-flash|hype-maxed-flash/, { timeout: 1200 });
        const events = await page.evaluate(() => (window as unknown as { hypeAnimations: string[] }).hypeAnimations);
        expect(events).toEqual(motion === "reduce" ? [] : ["1:0.45s", "1:0.45s"]);
        if (startingHype === 4) {
          await expect(wrap).toHaveClass(/hype-maxed/);
        }
      }
    });
  }

  test("run away keeps wave and shows next foe", async ({ page }) => {
    await startFreshRun(page);
    const waveBefore = await page.locator("#wave-banner").textContent();
    const foeBefore = await page.locator("#foe-name").textContent();
    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(
      /run away from/i,
      { timeout: 10_000 }
    );
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#wave-banner")).toHaveText(waveBefore ?? "");
    await expect(page.locator("#foe-name")).not.toHaveText(foeBefore ?? "");
  });

test.describe("foe queue — run away", () => {
  test("run keeps wave number and changes foe", async ({ page }) => {
    await startFreshRun(page);
    const waveBefore = await page.locator("#wave-banner").textContent();
    const foeBefore = await page.locator("#foe-name").textContent();

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });
    await expect(page.locator("#wave-banner")).toHaveText(waveBefore ?? "");
    await expect(page.locator("#foe-name")).not.toHaveText(foeBefore ?? "");
  });

  test("run grants one free heal roll when hurt", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      player: { hp: 6, maxHp: 20 },
      combatHints: {
        dismissedAttackHint: true,
        dismissedHealHint: true,
        dismissedDanceHint: true,
      },
    });
    await reloadAfterSavePatch(page);

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });

    const hpText = await page.locator("#player-hp-text").textContent();
    const match = hpText?.match(/^(\d+)\/20$/);
    expect(match).not.toBeNull();
    const hp = Number(match![1]);
    expect(hp).toBeGreaterThan(6);
    expect(hp).toBeLessThanOrEqual(13);
  });

  test("skipped foe id is stored and never reappears after run", async ({ page }) => {
    await startFreshRun(page);
    const foeBefore = await page.locator("#foe-name").textContent();

    await clickCombatRun(page);
    await expect(page.locator("#battle-text")).toContainText(/run into/i, {
      timeout: 15_000,
    });

    const deferred = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      const data = JSON.parse(raw!) as { snapshot?: { deferredFoeIds?: string[] } };
      return data.snapshot?.deferredFoeIds ?? [];
    }, STORAGE_KEY);

    expect(deferred.length).toBe(1);
    expect(foeBefore?.length).toBeGreaterThan(0);
    const current = await readSaveSnapshot(page);
    expect(current.foeQueueIds).not.toContain(deferred[0]);
    await reloadAfterSavePatch(page);
    const restored = await readSaveSnapshot(page);
    expect(restored.foeQueueIds).toEqual(current.foeQueueIds);
    expect(restored.deferredFoeIds).toEqual(deferred);
    await expect(page.locator("#foe-name")).not.toHaveText(foeBefore ?? "");
  });

  test("Run is disabled when every remaining foe is needed to win", async ({ page }) => {
    await startFreshRun(page);
    const queue = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).snapshot.foeQueueIds as string[], STORAGE_KEY);
    await patchSaveSnapshot(page, { foeQueueIds: queue.slice(0, 30) });
    await reloadAfterSavePatch(page);
    await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Attack" })).toBeEnabled();
  });

});


test.describe("combat — foe hype", () => {
  test("foe hype drops by one when player damage lands", async ({ page }) => {
    await startFreshRun(page);
    await patchSaveSnapshot(page, {
      foeHypeLevel: 3,
      foe: { hp: 40, maxHp: 40 },
      combatHints: { dismissedAttackHint: true },
    });
    await reloadAfterSavePatch(page);

    await expect(page.locator("#foe-buff")).toHaveText("HYPE 3/5");
    await page.getByRole("button", { name: "Attack" }).click();
    await expect(page.locator("#battle-text")).toContainText(/You hit/i, {
      timeout: 10_000,
    });
    await expect(page.locator("#foe-buff")).toHaveText("HYPE 2/5");
  });
});

test('after exhausting spare foes, Run locks and the remaining three distinct opponents can be defeated', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await startFreshRun(page);
  const start=await readSaveSnapshot(page);
  const queue=start.foeQueueIds as string[];
  expect(queue.length).toBeGreaterThanOrEqual(100);
  const remaining=queue.slice(0,4);
  const skipped=queue.slice(4,73);
  await patchSaveSnapshot(page,{wave:28,foeQueueIds:remaining,deferredFoeIds:skipped});
  await reloadAfterSavePatch(page);
  await clickCombatRun(page);
  await expect(page.locator('#battle-text')).toContainText(/run into/i,{timeout:10000});
  await expect(page.getByRole('button',{name:'Run',exact:true})).toBeDisabled();
  const afterRun=await readSaveSnapshot(page);
  expect(afterRun.foeQueueIds).toEqual(remaining.slice(1));
  expect(afterRun.deferredFoeIds).toEqual([...skipped,remaining[0]]);
  for(let wave=28;wave<=30;wave++){
    await patchSaveSnapshot(page,{foe:{hp:1}});
    await reloadAfterSavePatch(page);
    await expect(page.getByRole('button',{name:'Run',exact:true})).toBeDisabled();
    const snapshot=await readSaveSnapshot(page);
    expect((snapshot.foe as {id:string}).id).toBe(remaining[wave-27]);
    await page.getByRole('button',{name:'Attack',exact:true}).click();
    if(wave<30) await expect(page.locator('#wave-banner')).toHaveText(`Wave ${wave+1} / 30`);
  }
  await expect(page.locator('#game-over-tag')).toHaveText('YOU WIN!');
  await expect(page.locator('#stat-wins')).toHaveText('1');
});
