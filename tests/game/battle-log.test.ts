/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  announceBattleLines,
  clearBattleAnnouncement,
  silenceBattleAnnouncements,
  cancelPendingBattleAnnouncement,
  resetBattleAnnouncements,
  appendDanceHypeSuffix,
  clearLog,
  danceHypeSuffix,
  formatFoeInText,
  logEndTitle,
  rememberBattleLogEntry,
  resetBattleLogHistory,
} from "../../src/game/battle-log.js";
import { gameState } from "../../src/game/state.js";

describe("battle-log — dance hype suffix helpers", () => {
  it("formats gain, cap, and empty suffixes", () => {
    expect(danceHypeSuffix(2, false)).toBe("+2 HYPE");
    expect(danceHypeSuffix(0, true)).toBe("MAX HYPE");
    expect(danceHypeSuffix(0, false)).toBe("");
  });

  it("appends suffix only when non-empty", () => {
    expect(appendDanceHypeSuffix("You groove.", "+1 HYPE")).toBe("You groove. +1 HYPE");
    expect(appendDanceHypeSuffix("You groove.", "")).toBe("You groove.");
  });
});

describe("battle-log — formatFoeInText", () => {
  it("substitutes the current foe name", () => {
    gameState.foe = {
      id: "test-foe",
      name: "Rotten Roach",
      emoji: "🐜",
      hp: 10,
      maxHp: 10,
      attack: 3,
      level: 1,
    };
    expect(formatFoeInText("{foe} boos loudly.")).toBe("Rotten Roach boos loudly.");
    expect(formatFoeInText("{foe} and {foe}")).toBe("Rotten Roach and Rotten Roach");
  });

  it("falls back when no foe is active", () => {
    gameState.foe = null;
    expect(formatFoeInText("{foe} waits.")).toBe("foe waits.");
  });
});

describe("battle-log — history entries", () => {
  beforeEach(() => {
    resetBattleLogHistory();
    gameState.wave = 3;
    gameState.waveAttempt = 2;
    gameState.turn = 4;
    gameState.hypeLevel = 2;
    gameState.foeHypeLevel = 1;
    gameState.foeColorTheme = "amber";
    gameState.foe = {
      id: "ghoulish-gob",
      name: "Ghoulish Gob",
      emoji: "👺",
      hp: 8,
      maxHp: 10,
      attack: 4,
      level: 1,
    };
  });

  it("stores wave title metadata for wave headers", () => {
    logEndTitle("WAVE 3");
    expect(gameState.battleLogHistory).toHaveLength(1);
    expect(gameState.battleLogHistory[0]).toMatchObject({
      title: "WAVE 3",
      waveTitle: { wave: 3, attempt: 2 },
      wave: 3,
      foeColorTheme: "amber",
    });
  });

  it("captures combat stats on action entries", () => {
    rememberBattleLogEntry(
      [
        { text: "You hit!", kind: "player" },
        { text: "Ouch!", kind: "foe" },
      ],
      "Attack",
      undefined,
      5
    );
    const entry = gameState.battleLogHistory[0]!;
    expect(entry.turn).toBe(5);
    expect(entry.action).toBe("Attack");
    expect(entry.playerPower).toBe(2);
    expect(entry.foePower).toBe(1);
    expect(entry.lines).toHaveLength(2);
  });
});

describe("battle-log — clearLog", () => {
  beforeEach(() => {
    resetBattleLogHistory();
    rememberBattleLogEntry([{ text: "old", kind: "info" }]);
  });

  it("resets history and battle text placeholder", () => {
    clearLog();
    expect(gameState.battleLogHistory).toHaveLength(0);
    expect(document.getElementById("battle-text")?.textContent).toBe("What will you do?");
    expect(document.getElementById("battle-text")?.className).toBe("battle-text battle-info");
  });
});

describe("battle-log — live combat announcements", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gameState.phase = "combat";
    gameState.player.hp = 20;
    resetBattleAnnouncements();
  });
  afterEach(() => {
    resetBattleAnnouncements();
    vi.useRealTimers();
  });

  it("separates HYPE text from the foe response in one announcement", () => {
    announceBattleLines([{ text: "You spin. +1 HYPE" }, { text: "Guilty Goat claps." }]);
    vi.advanceTimersByTime(850);
    expect(document.getElementById("battle-announcement")?.textContent).toBe("You spin. +1 HYPE. Guilty Goat claps.");
  });

  it("coalesces pending announcements and cancels them at game over", () => {
    const status = document.getElementById("battle-announcement");
    announceBattleLines([{ text: "Old result." }]);
    announceBattleLines([{ text: "Latest result." }]);
    vi.advanceTimersByTime(850);
    expect(status?.textContent).toBe("Latest result.");
    announceBattleLines([{ text: "Pending result." }]);
    gameState.phase = "gameover";
    clearBattleAnnouncement();
    vi.advanceTimersByTime(850);
    expect(status?.textContent).toBe("");
  });

  it("publishes only the latest result after rapid turns and conservatively paces updates", () => {
    const status = document.getElementById("battle-announcement");
    for (let index = 1; index <= 12; index++) {
      announceBattleLines([{ text: `Turn ${index}. You hit the foe.` }]);
      vi.advanceTimersByTime(200);
      expect(status?.textContent).toBe("");
    }
    vi.advanceTimersByTime(650);
    expect(status?.textContent).toBe("Turn 12. You hit the foe.");
    announceBattleLines([{ text: "Turn 13." }]);
    vi.advanceTimersByTime(1000);
    expect(status?.textContent).toBe("Turn 12. You hit the foe.");
    announceBattleLines([{ text: "Turn 14." }]);
    vi.advanceTimersByTime(2499);
    expect(status?.textContent).toBe("Turn 12. You hit the foe.");
    vi.advanceTimersByTime(1);
    expect(status?.textContent).toBe("Turn 14.");
  });

  it("cancels a pending result when another action starts before it can be announced", () => {
    const status = document.getElementById("battle-announcement")!;
    announceBattleLines([{ text: "Previous action." }]);
    vi.advanceTimersByTime(800);
    cancelPendingBattleAnnouncement();
    vi.advanceTimersByTime(1000);
    expect(status.textContent).toBe("");
    announceBattleLines([{ text: "New action." }]);
    vi.advanceTimersByTime(850);
    expect(status.textContent).toBe("New action.");
  });

  it("suppresses fatal results before the death animation and restores live speech on restart", () => {
    const status = document.getElementById("battle-announcement")!;
    announceBattleLines([{ text: "Earlier action." }]);
    vi.advanceTimersByTime(850);
    announceBattleLines([{ text: "Pending action." }]);
    gameState.player.hp = 0;
    silenceBattleAnnouncements();
    announceBattleLines([{ text: "Fatal hit." }]);
    vi.advanceTimersByTime(30000);
    expect(status.textContent).toBe("");
    expect(status.getAttribute("aria-live")).toBe("off");
    expect(status.getAttribute("aria-hidden")).toBe("true");
    gameState.player.hp = 20;
    resetBattleAnnouncements();
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.hasAttribute("aria-hidden")).toBe(false);
    announceBattleLines([{ text: "New run." }]);
    vi.advanceTimersByTime(850);
    expect(status.textContent).toBe("New run.");
  });

  it("clears previously published and pending combat speech when the run ends", () => {
    const status = document.getElementById("battle-announcement")!;
    announceBattleLines([{ text: "You hit. The foe hits you." }]);
    vi.advanceTimersByTime(850);
    expect(status.textContent).toBe("You hit. The foe hits you.");
    announceBattleLines([{ text: "Stale result." }]);
    gameState.phase = "gameover";
    clearBattleAnnouncement();
    vi.advanceTimersByTime(30000);
    expect(status.textContent).toBe("");
  });
});
