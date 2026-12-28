import { applyColorMode, parseColorMode, runColorModeTransition } from "../lib/color-mode.js";
import { applyFoeColorTheme, applyHeroColorTheme } from "./colors.js";
import { el } from "./dom.js";
import { CAMPAIGN_WAVES } from "./constants.js";
import { loadSave as loadSaveFromStorage, readPersistedFields, withSaveMeta as withSaveMetaForMode, writeSaveJson } from "./save-io.js";
import { gameState } from "./state.js";

type ThemePreference = "light" | "dark" | "device";
const THEME_PREFERENCE_KEY = "critterwave-theme-preference";
let themePreference: ThemePreference = "dark";
const deviceTheme = () => window.matchMedia("(prefers-color-scheme: dark)");

function resolvedTheme(): "light" | "dark" {
  return themePreference === "device" ? (deviceTheme().matches ? "dark" : "light") : themePreference;
}

function applyThemePreference(animate: boolean): void {
  gameState.currentColorMode = resolvedTheme();
  const update = () => {
    applyColorMode(gameState.currentColorMode);
    const checked = document.querySelector<HTMLInputElement>(`input[name="game-theme"][value="${themePreference}"]`);
    if (checked) checked.checked = true;
    applyHeroColorTheme(gameState.heroColorTheme);
    applyFoeColorTheme(gameState.foeColorTheme);
  };
  if (animate) runColorModeTransition(update); else update();
}

export function initColorMode(): void {
  themePreference = parseColorMode(loadSaveFromStorage(gameState.currentColorMode).colorMode);
  try {
    const stored = localStorage.getItem(THEME_PREFERENCE_KEY);
    if (stored === "light" || stored === "dark" || stored === "device") themePreference = stored;
  } catch { /* storage unavailable */ }
  applyThemePreference(false);
  deviceTheme().addEventListener("change", () => {
    if (themePreference === "device") applyThemePreference(false);
  });
}

export function setThemePreference(value: string): void {
  if (value !== "light" && value !== "dark" && value !== "device") return;
  themePreference = value;
  try { localStorage.setItem(THEME_PREFERENCE_KEY, value); } catch { /* unavailable */ }
  applyThemePreference(true);
  writeSaveJson(withSaveMetaForMode(readPersistedFields(), gameState.currentColorMode));
}

export function renderRecords(): void {
  const save = loadSaveFromStorage(gameState.currentColorMode);
  el.best.textContent = `${save.bestWave}/${CAMPAIGN_WAVES}`;
  el.wins.textContent = String(save.wins);
  el.bestRecord.hidden = save.wins > 0;
  el.winsRecord.hidden = save.wins === 0;
  el.runs.textContent = String(save.runsPlayed);
}
