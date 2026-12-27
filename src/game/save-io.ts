import type { ColorMode } from "../lib/color-mode.js";
import { clampInt, parsePendingConfirm, parseSaveMeta, parseSaveRecord } from "../lib/save-validation.js";
import { parseSoundChannelLevel } from "../lib/sound-volume-preset.js";
import { CAMPAIGN_WAVES, LEGACY_STORAGE_KEYS, STORAGE_KEY } from "./constants.js";
import { HERO_EMOJIS } from "./data.js";
import { LEGACY_CAMPAIGN_BACKUP_KEY } from "./storage-keys.js";
import type { SaveData } from "./types.js";

export function migrateLegacyStorageKey(): void {
  if (localStorage.getItem(STORAGE_KEY)) {
    return;
  }

  for (const legacyKey of LEGACY_STORAGE_KEYS) {
    const raw = localStorage.getItem(legacyKey);
    if (raw) {
      localStorage.setItem(STORAGE_KEY, raw);
      localStorage.removeItem(legacyKey);
      return;
    }
  }
}

const LEGACY_CAMPAIGN_WAVES = 100;

function convertLegacyWave(value: unknown): number {
  const wave = clampInt(value, 1, LEGACY_CAMPAIGN_WAVES, 1);
  return Math.floor((wave - 1) * CAMPAIGN_WAVES / LEGACY_CAMPAIGN_WAVES) + 1;
}

/** Convert proportionally once, preserving the exact pre-2.0 save locally. */
export function migrateCampaignSave(raw: string): string {
  let saved: Record<string, unknown> | null;
  try {
    saved = parseSaveRecord(JSON.parse(raw));
  } catch {
    return raw;
  }
  if (!saved || saved.campaignWaves === CAMPAIGN_WAVES) return raw;
  if (!localStorage.getItem(LEGACY_CAMPAIGN_BACKUP_KEY)) {
    localStorage.setItem(LEGACY_CAMPAIGN_BACKUP_KEY, raw);
  }
  const oldBest = clampInt(saved.bestWave, 0, LEGACY_CAMPAIGN_WAVES, 0);
  const converted = {
    ...saved,
    campaignWaves: CAMPAIGN_WAVES,
    bestWave: Math.floor(oldBest * CAMPAIGN_WAVES / LEGACY_CAMPAIGN_WAVES),
  } as Record<string, unknown>;
  const snapshot = parseSaveRecord(saved.snapshot);
  if (snapshot) {
    if (snapshot.phase === "victory" || snapshot.phase === "gameover") {
      // Archive the completed 1.x run rather than display it as a 2.0 result.
      delete converted.snapshot;
      converted.setupActive = true;
    } else {
      const log = Array.isArray(snapshot.battleLogHistory)
        ? snapshot.battleLogHistory.map(entry => {
            const record = parseSaveRecord(entry);
            if (!record) return entry;
            const title = parseSaveRecord(record.waveTitle);
            return { ...record, wave: convertLegacyWave(record.wave),
              ...(title ? { waveTitle: { ...title, wave: convertLegacyWave(title.wave) } } : {}) };
          })
        : snapshot.battleLogHistory;
      converted.snapshot = { ...snapshot, wave: convertLegacyWave(snapshot.wave), battleLogHistory: log };
    }
  }
  const updated = JSON.stringify(converted);
  localStorage.setItem(STORAGE_KEY, updated);
  return updated;
}

export function getStorageRaw(): string | null {
  migrateLegacyStorageKey();
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === null ? null : migrateCampaignSave(raw);
}

export function writeSaveJson(data: Record<string, unknown>): void {
  getStorageRaw();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, campaignWaves: CAMPAIGN_WAVES }));
}

export function clearLegacyCampaignBackup(): void {
  localStorage.removeItem(LEGACY_CAMPAIGN_BACKUP_KEY);
  for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key);
}

export function readPersistedFields(): Record<string, unknown> {
  try {
    const raw = getStorageRaw();
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const fields: Record<string, unknown> = {};
    if (typeof parsed.playerEmoji === "string") {
      fields.playerEmoji = parsed.playerEmoji;
    }
    if (typeof parsed.heroName === "string") {
      fields.heroName = parsed.heroName;
    }
    if (typeof parsed.heroColorTheme === "string") {
      fields.heroColorTheme = parsed.heroColorTheme;
    }
    if (parsed.setupActive === true) {
      fields.setupActive = true;
    }
    if (parsed.soundMuted === true) {
      fields.soundMuted = true;
    }
    if (parsed.musicMuted === true) {
      fields.musicMuted = true;
    }
    if (parsed.sfxMuted === true) {
      fields.sfxMuted = true;
    }
    const musicLevel = parseSoundChannelLevel(parsed.musicLevel);
    if (musicLevel) {
      fields.musicLevel = musicLevel;
    }
    const sfxLevel = parseSoundChannelLevel(parsed.sfxLevel);
    if (sfxLevel) {
      fields.sfxLevel = sfxLevel;
    }
    if (parsed.snapshot && typeof parsed.snapshot === "object") {
      fields.snapshot = parsed.snapshot;
    }
    const pendingConfirm = parsePendingConfirm(parsed.pendingConfirm);
    if (pendingConfirm) {
      fields.pendingConfirm = pendingConfirm;
    }
    return fields;
  } catch {
    return {};
  }
}

export function loadSave(fallbackColorMode: ColorMode): SaveData {
  try {
    const raw = getStorageRaw();
    if (!raw) {
      return { bestWave: 0, wins: 0, runsPlayed: 0, colorMode: fallbackColorMode };
    }
    return parseSaveMeta(JSON.parse(raw) as unknown, {
      allowedHeroEmojis: HERO_EMOJIS,
      campaignWaves: CAMPAIGN_WAVES,
    });
  } catch {
    return { bestWave: 0, wins: 0, runsPlayed: 0, colorMode: fallbackColorMode };
  }
}

export function withSaveMeta(
  fields: Record<string, unknown> = {},
  colorMode: ColorMode
): Record<string, unknown> {
  const save = loadSave(colorMode);
  return {
    campaignWaves: CAMPAIGN_WAVES,
    bestWave: save.bestWave,
    wins: save.wins,
    runsPlayed: save.runsPlayed,
    colorMode,
    musicLevel: save.musicLevel,
    sfxLevel: save.sfxLevel,
    ...fields,
  };
}
