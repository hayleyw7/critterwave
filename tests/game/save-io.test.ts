/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  LEGACY_STORAGE_KEYS,
  LEGACY_CAMPAIGN_BACKUP_KEY,
  STORAGE_KEY,
} from "../../src/game/storage-keys.js";
import {
  getStorageRaw,
  clearLegacyCampaignBackup,
  loadSave,
  migrateLegacyStorageKey,
} from "../../src/game/save-io.js";

describe("save-io — storage key migration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("uses critterwave-v1.1 as the current storage key", () => {
    expect(STORAGE_KEY).toBe("critterwave-v1.1");
    expect(LEGACY_STORAGE_KEYS).toEqual([
      "critterwave-v1.0",
      "critterwave-v0.7",
      "critterwave-v6",
    ]);
  });

  it("migrates legacy v1.0 save data to v1.1 and removes the old key", () => {
    const legacyKey = LEGACY_STORAGE_KEYS[0]!;
    const payload = JSON.stringify({
      bestWave: 12,
      runsPlayed: 3,
      colorMode: "light",
      heroName: "Pat",
    });
    localStorage.setItem(legacyKey, payload);

    migrateLegacyStorageKey();

    expect(localStorage.getItem(STORAGE_KEY)).toBe(payload);
    expect(localStorage.getItem(legacyKey)).toBeNull();
  });

  it("migrates legacy v6 save data to v1.1 and removes the old key", () => {
    const legacyKey = LEGACY_STORAGE_KEYS[2]!;
    const payload = JSON.stringify({
      bestWave: 21,
      runsPlayed: 5,
      colorMode: "dark",
      heroName: "Sam",
    });
    localStorage.setItem(legacyKey, payload);

    migrateLegacyStorageKey();

    expect(localStorage.getItem(STORAGE_KEY)).toBe(payload);
    expect(localStorage.getItem(legacyKey)).toBeNull();
  });

  it("does not overwrite an existing v1.1 save when legacy data is present", () => {
    const legacyKey = LEGACY_STORAGE_KEYS[0]!;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ bestWave: 99, runsPlayed: 1, colorMode: "dark" })
    );
    localStorage.setItem(
      legacyKey,
      JSON.stringify({ bestWave: 1, runsPlayed: 0, colorMode: "light" })
    );

    migrateLegacyStorageKey();

    expect(loadSave("dark").bestWave).toBe(29);
    expect(localStorage.getItem(legacyKey)).not.toBeNull();
  });

  it("migrates on first read through getStorageRaw", () => {
    const legacyKey = LEGACY_STORAGE_KEYS[1]!;
    localStorage.setItem(
      legacyKey,
      JSON.stringify({ bestWave: 4, runsPlayed: 2, colorMode: "dark" })
    );

    expect(getStorageRaw()).toContain('"bestWave":1');
    expect(localStorage.getItem(legacyKey)).toBeNull();
    expect(loadSave("dark").bestWave).toBe(1);
  });
  it("preserves original legacy data and converts active wave 55 to wave 17 exactly once", () => {
    const raw = JSON.stringify({
      bestWave: 56, runsPlayed: 3, colorMode: "light", musicLevel: "low",
      snapshot: { wave: 55, phase: "combat", player: { hp: 26 }, foeQueueIds: ["b", "c"], deferredFoeIds: ["a"] },
    });
    localStorage.setItem(STORAGE_KEY, raw);
    const migrated = JSON.parse(getStorageRaw()!);
    expect(migrated).toMatchObject({ campaignWaves: 30, bestWave: 16, runsPlayed: 3,
      colorMode: "light", musicLevel: "low", snapshot: { wave: 17, phase: "combat",
        player: { hp: 26 }, foeQueueIds: ["b", "c"], deferredFoeIds: ["a"] } });
    expect(localStorage.getItem(LEGACY_CAMPAIGN_BACKUP_KEY)).toBe(raw);
    expect(JSON.parse(getStorageRaw()!)).toEqual(migrated);
    clearLegacyCampaignBackup();
    expect(localStorage.getItem(LEGACY_CAMPAIGN_BACKUP_KEY)).toBeNull();
  });

  it("archives an old completed campaign without falsely declaring a 2.0 victory", () => {
    const raw = JSON.stringify({ bestWave: 100, runsPlayed: 2, snapshot: { wave: 100, phase: "victory" } });
    localStorage.setItem(STORAGE_KEY, raw);
    const migrated = JSON.parse(getStorageRaw()!);
    expect(migrated).toMatchObject({ bestWave: 30, runsPlayed: 2, setupActive: true });
    expect(migrated.snapshot).toBeUndefined();
    expect(localStorage.getItem(LEGACY_CAMPAIGN_BACKUP_KEY)).toBe(raw);
  });

});
