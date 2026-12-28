import { delayedTransitionStatus } from "./transition-status.js";
import { blockCombatForScreenEnd } from "../lib/combat-gate.js";
import { attackTeachText } from "../lib/combat-hints.js";
import { HERO_PICKER_ORDER, heroPickerEmojisForViewport, isMobileHeroPickerViewport, measureHeroPickerColumnCount, resolveHeroPickerEmoji, trimHeroPickerEmojisToFullRows, estimateHeroPickerColumnCount } from "../lib/hero-groups.js";
import { isDebugHost } from "../lib/save-validation.js";
import { startVictoryCelebration, stopVictoryCelebration } from "../ui/victory-celebration.js";
import { defeatedVictoryEmojis } from "../lib/victory-defeated.js";
import { bindHelpDialog, restoreHelpDialog, bindSettingsDialog, closeSettings, openSettings } from "./app-help.js";
import {
  clearLog,
  resetBattleAnnouncements,
  showBattleLines,
  logEndTitle,
  logWaveStart,
  revealBattleLog,
} from "./battle-log.js";
import { resetGame, endGame, winCampaign, renderGameOverSummary, onAttack, onHeal, onDance, onRun, canUseCombatActions, applyCombatGateState, combatGateState } from "./combat.js";
import { applyHeroColorTheme } from "./colors.js";
import { CAMPAIGN_WAVES, SKIP_EXIT_FLUSH_KEY } from "./constants.js";
import { HEROES } from "./data.js";
import { el } from "./dom.js";
import { activateModal, deactivateModal, trapModalTab } from "./modal-focus.js";
import { persist, persistStatsOnly, persistSetupDraft, loadSave, loadSnapshot, applySnapshot, setConfirmActions, bindConfirmDialog, bindPageExitPersist, restorePendingConfirmIfNeeded, withSaveMeta, presentConfirm } from "./persistence.js";
import { clearLegacyCampaignBackup, migrateLegacyStorageKey, writeSaveJson } from "./save-io.js";
import { resolveHeroColorTheme, resolveSetupHeroColorTheme, resolveSavedHeroName, getHeroLabelForEmoji, readHeroNameFromSetup } from "./hero-setup.js";
import { initColorMode, setThemePreference, renderRecords } from "./theme.js";
import {
  initAudioFromSave,
  sfxUiClick,
  syncBgmForPhase,
  setChannelLevel,
  toggleGlobalMute,
  unlockAudio,
} from "./audio.js";
import { focusResults, render } from "./presentation.js";
import { bindPanelScrollbar, bindRetroScrollbar } from "../ui/retro-scrollbar.js";
import {
  bindSetupColorPicker,
  buildHeroColorSwatches,
  closeHeroColorPopup,
  getSetupBlockers,
  readHeroColorThemeFromSetup,
  showSetupBlockedHint,
  updateSetupStartButton,
} from "./setup-ui.js";
import { gameState } from "./state.js";
import { INTRO_SEEN_KEY } from "./storage-keys.js";
import { canFleeCurrentWave, getCampaignLength } from "./stats.js";
import { bindCombatTeachPopupDismissal, bindFooterTeachPopupResize } from "./teach-popups.js";
import { type DebugCombatAction } from "./types.js";

export function hasDebugWin(): boolean {
  return (
    isDebugHost(window.location.hostname) &&
    new URLSearchParams(window.location.search).get("debug") === "win"
  );
}
export function ensureDebugHeroChoice(): void {
  if (gameState.player.emoji) {
    return;
  }
  const first = HEROES[0]!;
  applyHeroChoice(first.emoji, first.label);
  applyHeroColorTheme(resolveHeroColorTheme(loadSave()));
}

export function waitForDebugTick(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

export function performDebugCombatAction(action: DebugCombatAction): void {
  switch (action) {
    case "heal":
      onHeal();
      return;
    case "dance":
      onDance();
      return;
    case "run":
      onRun();
      return;
    default:
      onAttack();
  }
}

export function scriptedDebugAction(
  actions: readonly DebugCombatAction[],
  index: number,
  campaignLength: number
): { action: DebugCombatAction; nextIndex: number } {
  if (index >= actions.length) {
    return { action: "attack", nextIndex: index };
  }
  const candidate = actions[index]!;
  if (candidate === "run" && (gameState.wave >= campaignLength || !canFleeCurrentWave())) {
    return { action: "attack", nextIndex: index + 1 };
  }
  return { action: candidate, nextIndex: index + 1 };
}

export function tuneDebugLoseLogFoe(): void {
  if (!gameState.foe) {
    return;
  }
  if (gameState.foe.maxHp < 60) {
    gameState.foe.maxHp = 60;
    gameState.foe.hp = Math.max(gameState.foe.hp, 60);
  }
  gameState.foe.attack = Math.max(gameState.foe.attack, 12);
}

export function triggerDebugWin(): void {
  hideSetup();
  ensureDebugHeroChoice();

  gameState.wave = getCampaignLength();
  clearLog();
  winCampaign();
}

export async function triggerDebugWinLog(): Promise<void> {
  hideSetup();
  ensureDebugHeroChoice();

  gameState.debugInstantTransitions = true;
  try {
    const campaignLength = getCampaignLength();
    const scriptedActions: readonly DebugCombatAction[] = [
      "dance",
      "heal",
      "attack",
      "run",
      "dance",
      "attack",
      "heal",
      "attack",
    ];
    let scriptedActionIndex = 0;
    resetGame();
    gameState.player.hp = 9999;
    gameState.player.maxHp = 9999;
    gameState.player.attack = 9999;
    render();
    persist();

    while (gameState.phase === "combat") {
      if (!gameState.foe) {
        await waitForDebugTick();
        continue;
      }
      if (!canUseCombatActions()) {
        await waitForDebugTick();
        continue;
      }
      gameState.player.attack = 9999;
      const scripted = scriptedDebugAction(
        scriptedActions,
        scriptedActionIndex,
        campaignLength
      );
      scriptedActionIndex = scripted.nextIndex;
      let action = scripted.action;
      if (
        action === "attack" &&
        gameState.wave < campaignLength &&
        gameState.waveAttempt === 1 &&
        gameState.turn === 1
      ) {
        if (gameState.wave % 9 === 0 && canFleeCurrentWave()) {
          action = "run";
        } else if (gameState.wave % 19 === 0) {
          action = "heal";
        } else if (gameState.wave % 12 === 0) {
          action = "dance";
        }
      }
      performDebugCombatAction(action);
      await waitForDebugTick();
    }
  } finally {
    gameState.debugInstantTransitions = false;
  }
}

export function triggerDebugLose(): void {
  console.info("[critterwave] debug lose fired");
  hideSetup();
  ensureDebugHeroChoice();
  resetGame();
  gameState.player.hp = 0;
  endGame();
}

export async function triggerDebugLoseLog(): Promise<void> {
  hideSetup();
  ensureDebugHeroChoice();

  gameState.debugInstantTransitions = true;
  try {
    const campaignLength = getCampaignLength();
    const scriptedActions: readonly DebugCombatAction[] = [
      "dance",
      "heal",
      "run",
      "dance",
      "heal",
      "attack",
    ];
    let scriptedActionIndex = 0;
    resetGame();
    gameState.player.hp = 40;
    gameState.player.maxHp = 40;
    gameState.player.attack = 1;
    tuneDebugLoseLogFoe();
    render();
    persist();

    while (gameState.phase === "combat") {
      if (!gameState.foe) {
        await waitForDebugTick();
        continue;
      }
      if (!canUseCombatActions()) {
        await waitForDebugTick();
        continue;
      }
      tuneDebugLoseLogFoe();
      const scripted = scriptedDebugAction(
        scriptedActions,
        scriptedActionIndex,
        campaignLength
      );
      scriptedActionIndex = scripted.nextIndex;
      performDebugCombatAction(scripted.action);
      await waitForDebugTick();
    }
  } finally {
    gameState.debugInstantTransitions = false;
  }
}

export function mountDebugHooks(): boolean {
  if (!isDebugHost(window.location.hostname)) {
    return false;
  }

  const debugMode = new URLSearchParams(window.location.search).get("debug");

  if (debugMode === "lose") {
    triggerDebugLose();
    return true;
  }

  if (debugMode === "lose-log") {
    window.critterwave = {
      win: triggerDebugWin,
      lose: triggerDebugLose,
      winLog: triggerDebugWinLog,
      loseLog: triggerDebugLoseLog,
    };
    window.setTimeout(() => {
      void triggerDebugLoseLog();
    }, 0);
    console.info(
      "[critterwave] Debug: simulated lose log — or load with ?debug=lose-log"
    );

    return true;
  }

  if (debugMode === "win") {
    window.critterwave = {
      win: triggerDebugWin,
      lose: triggerDebugLose,
      winLog: triggerDebugWinLog,
      loseLog: triggerDebugLoseLog,
    };
    console.info(
      "[critterwave] Debug: critterwave.win() / lose() / winLog() / loseLog() — or load with ?debug=win|win-log|lose|lose-log"
    );
    return false;
  }

  if (debugMode === "win-log") {
    window.critterwave = {
      win: triggerDebugWin,
      lose: triggerDebugLose,
      winLog: triggerDebugWinLog,
      loseLog: triggerDebugLoseLog,
    };
    window.setTimeout(() => {
      void triggerDebugWinLog();
    }, 0);
    console.info(
      "[critterwave] Debug: simulated win log — or load with ?debug=win-log"
    );
    return true;
  }

  return false;
}

export function maybeRunDebugWin(): void {
  if (!hasDebugWin()) {
    return;
  }

  triggerDebugWin();
}

export function applyHeroChoice(emoji: string, label: string): void {
  gameState.player.emoji = emoji;
  gameState.player.name = label;
  gameState.pendingHeroEmoji = emoji;
  gameState.pendingHeroLabel = label;
}

export function resolvePickerHeroEmoji(emoji: string): string {
  const mobile = isMobileHeroPickerViewport();
  if (heroPickerEmojisForViewport(HERO_PICKER_ORDER, mobile).includes(emoji)) return emoji;
  const remPx =
    typeof window !== "undefined"
      ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      : 16;
  const columns = estimateHeroPickerColumnCount(
    getHeroPickerContainerWidth(),
    remPx
  );
  return resolveHeroPickerEmoji(emoji, HERO_PICKER_ORDER, mobile, columns);
}

function getHeroPickerContainerWidth(): number {
  const width = el.heroPicker.clientWidth;
  if (width > 0) {
    return width;
  }
  if (typeof window === "undefined") {
    return 0;
  }
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const panelWidth = Math.min(window.innerWidth - 2 * 1.25 * remPx, 720);
  return panelWidth - 2 * 1.25 * remPx;
}

function trimHeroPickerGridToFullRows(
  grid: HTMLElement,
  candidates: readonly string[],
  columns: number
): string[] {
  const trimmed = trimHeroPickerEmojisToFullRows(candidates, columns, gameState.pendingHeroEmoji);
  const trimmedSet = new Set(trimmed);
  for (const btn of [...grid.querySelectorAll<HTMLButtonElement>(".emoji-pick")]) {
    if (!trimmedSet.has(btn.dataset.emoji ?? "")) {
      btn.remove();
    }
  }
  return trimmed;
}

function heroPickerHasPartialRow(grid: HTMLElement): boolean {
  const count = grid.querySelectorAll(".emoji-pick").length;
  if (count === 0) {
    return false;
  }
  const columns = measureHeroPickerColumnCount(grid);
  return count % columns !== 0;
}

function syncPendingHeroAfterPickerTrim(trimmed: readonly string[]): void {
  if (trimmed.includes(gameState.pendingHeroEmoji)) {
    return;
  }
  const next = trimmed[0];
  if (!next) {
    return;
  }
  gameState.pendingHeroEmoji = next;
  gameState.pendingHeroLabel = getHeroLabelForEmoji(next);
  for (const btn of el.heroPicker.querySelectorAll<HTMLButtonElement>(".emoji-pick")) {
    const selected = btn.dataset.emoji === next;
    btn.classList.toggle("selected", selected);
    btn.setAttribute("aria-checked", String(selected));
    btn.tabIndex = selected ? 0 : -1;
  }
}

let heroPickerViewportListener: (() => void) | null = null;

function bindHeroPickerViewportListener(): void {
  if (heroPickerViewportListener || typeof window === "undefined") {
    return;
  }
  heroPickerViewportListener = () => {
    if (!el.gameShell.classList.contains("setup-active")) {
      return;
    }
    const focused = document.activeElement?.closest<HTMLButtonElement>(".emoji-pick")?.dataset.emoji;
    buildHeroPicker();
    if (focused) {
      const match = [...el.heroPicker.querySelectorAll<HTMLButtonElement>(".emoji-pick")].find(btn => btn.dataset.emoji === focused);
      (match ?? el.heroPicker.querySelector<HTMLElement>(".emoji-pick.selected"))?.focus();
    }
  };
  window.addEventListener("resize", heroPickerViewportListener);
}

function unbindHeroPickerViewportListener(): void {
  if (!heroPickerViewportListener || typeof window === "undefined") {
    return;
  }
  window.removeEventListener("resize", heroPickerViewportListener);
  heroPickerViewportListener = null;
}

export function buildHeroPicker(): void {
  el.heroPicker.replaceChildren();

  const grid = document.createElement("div");
  grid.className = "emoji-picker-grid";
  const mobile = isMobileHeroPickerViewport();
  const candidates = heroPickerEmojisForViewport(HERO_PICKER_ORDER, mobile);

  el.heroPicker.appendChild(grid);
  void grid.offsetHeight;
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  let columns = measureHeroPickerColumnCount(grid);
  if (columns <= 1 && grid.clientWidth > 0) {
    columns = estimateHeroPickerColumnCount(grid.clientWidth, remPx);
  }
  let trimmed = trimHeroPickerEmojisToFullRows(candidates, columns, gameState.pendingHeroEmoji);
  const trimmedSet = new Set(trimmed);

  for (const hero of HEROES) {
    if (!trimmedSet.has(hero.emoji)) {
      continue;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-pick";
    btn.dataset.emoji = hero.emoji;
    btn.dataset.label = hero.label;
    btn.setAttribute("aria-label", hero.label);
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(hero.emoji === gameState.pendingHeroEmoji));
    btn.tabIndex = hero.emoji === gameState.pendingHeroEmoji ? 0 : -1;
    const glyph = document.createElement("span");
    glyph.className = "emoji-pick-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = hero.emoji;
    btn.appendChild(glyph);
    if (hero.emoji === gameState.pendingHeroEmoji) {
      btn.classList.add("selected");
    }
    btn.addEventListener("click", () => {
      if (gameState.pendingHeroEmoji === hero.emoji) return;
      for (const other of el.heroPicker.querySelectorAll<HTMLButtonElement>(".emoji-pick")) {
        const selected = other === btn;
        other.classList.toggle("selected", selected);
        other.setAttribute("aria-checked", String(selected));
        other.tabIndex = selected ? 0 : -1;
      }
      gameState.pendingHeroEmoji = hero.emoji;
      gameState.pendingHeroLabel = hero.label;
      updateSetupStartButton();
      persistSetupDraft();
    });
    btn.addEventListener("keydown", (event) => {
      const choices = Array.from(grid.querySelectorAll<HTMLButtonElement>(".emoji-pick"));
      const index = choices.indexOf(btn);
      let next: number;
      switch (event.key) {
        case "ArrowRight": case "ArrowDown": next = (index + 1) % choices.length; break;
        case "ArrowLeft": case "ArrowUp": next = (index - 1 + choices.length) % choices.length; break;
        case "Home": next = 0; break;
        case "End": next = choices.length - 1; break;
        default: return;
      }
      event.preventDefault();
      choices[next]?.focus();
      choices[next]?.click();
    });
    grid.appendChild(btn);
  }

  syncPendingHeroAfterPickerTrim(trimmed);

  requestAnimationFrame(() => {
    if (!grid.isConnected || !el.gameShell.classList.contains("setup-active")) {
      return;
    }
    if (!heroPickerHasPartialRow(grid)) {
      return;
    }
    const actualColumns = measureHeroPickerColumnCount(grid);
    trimmed = trimHeroPickerGridToFullRows(grid, candidates, actualColumns);
    syncPendingHeroAfterPickerTrim(trimmed);
  });
}

export function updateSetupSubtitle(): void {
  el.setupSubtitle.textContent = attackTeachText(CAMPAIGN_WAVES);
}

export function showSetup(): void {
  resetBattleAnnouncements();
  syncBgmForPhase("setup");
  const save = loadSave();
  closeHeroColorPopup();
  gameState.pendingHeroEmoji = resolvePickerHeroEmoji(save.playerEmoji ?? gameState.player.emoji);
  gameState.pendingHeroLabel = getHeroLabelForEmoji(gameState.pendingHeroEmoji);
  gameState.setupHintForced = false;
  updateSetupSubtitle();
  el.setupOverlay.classList.remove("hidden");
  el.gameShell.classList.add("setup-active");
  buildHeroPicker();
  bindHeroPickerViewportListener();
  el.heroNameInput.value = save.heroName ?? "";
  gameState.pendingHeroColorTheme = resolveSetupHeroColorTheme(save);
  buildHeroColorSwatches(persistSetupDraft);
  applyHeroColorTheme(gameState.pendingHeroColorTheme);
  updateSetupStartButton();
  activateModal(el.setupOverlay);
  el.heroPicker.querySelector<HTMLElement>(".emoji-pick.selected")?.focus({ preventScroll: true });
  persistSetupDraft();
}

export function hideSetup(): void {
  closeHeroColorPopup();
  unbindHeroPickerViewportListener();
  el.setupOverlay.classList.add("hidden");
  deactivateModal(el.setupOverlay);
  el.gameShell.classList.remove("setup-active");
}

export function confirmHeroAndStart(): boolean {
  const blockers = getSetupBlockers();
  if (blockers.length > 0) {
    showSetupBlockedHint();
    return false;
  }
  const heroName = readHeroNameFromSetup();
  if (!heroName) {
    showSetupBlockedHint();
    return false;
  }
  applyHeroChoice(gameState.pendingHeroEmoji, heroName);
  applyHeroColorTheme(readHeroColorThemeFromSetup());
  hideSetup();
  persistStatsOnly();
  if (gameState.foe) {
    resetGame();
  }
  return true;
}


export function applyNewRun(): void {
  persistStatsOnly();
  gameState.foe = null;
  gameState.phase = "combat";
  gameState.isNewRecord = false;
  stopVictoryCelebration(el.victoryEmojiLayer);
  el.gameOver.classList.add("hidden");
  deactivateModal(el.gameOver);
  showSetup();
}

export function applyClearData(): void {
  // Prevent page-exit persistence from restoring the deleted run during reload.
  try {
    sessionStorage.setItem(SKIP_EXIT_FLUSH_KEY, "1");
  } catch {
    /* sessionStorage unavailable */
  }
  gameState.foe = null;
  gameState.phase = "combat";
  gameState.isNewRecord = false;
  stopVictoryCelebration(el.victoryEmojiLayer);
  writeSaveJson(withSaveMeta({ bestWave: 0, wins: 0, runsPlayed: 0 }));
  clearLegacyCampaignBackup();
  localStorage.removeItem(INTRO_SEEN_KEY);
  // Reboot the original title flow instead of opening setup directly.
  window.location.reload();
}

export async function startNewGame(): Promise<boolean> {
  return presentConfirm("newRun", applyNewRun);
}

export async function resetStats(): Promise<boolean> {
  return presentConfirm("clearData", applyClearData);
}

export function bindActions(): void {
  let unlockAttempt: Promise<boolean> | null = null;
  const removeAudioUnlockListeners = () => {
    document.removeEventListener("pointerdown", unlockOnFirstInteraction, true);
    document.removeEventListener("click", unlockOnFirstInteraction, true);
    document.removeEventListener("keydown", unlockOnFirstInteraction, true);
  };
  const unlockOnFirstInteraction = () => {
    if (unlockAttempt) {
      return;
    }
    unlockAttempt = unlockAudio();
    void unlockAttempt.then((didUnlock) => {
      unlockAttempt = null;
      if (didUnlock) {
        removeAudioUnlockListeners();
      }
    });
  };
  document.addEventListener("pointerdown", unlockOnFirstInteraction, {
    capture: true,
  });
  document.addEventListener("click", unlockOnFirstInteraction, { capture: true });
  document.addEventListener("keydown", unlockOnFirstInteraction, {
    capture: true,
  });

  el.actions.addEventListener("click", (event) => {
    void unlockAudio();
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]");
    if (!target) return;

    const action = target.dataset.action;
    if (!canUseCombatActions()) return;

    sfxUiClick();
    switch (action) {
      case "attack":
        onAttack();
        break;
      case "heal":
        onHeal();
        break;
      case "dance":
        onDance();
        break;
      case "run":
        onRun();
        break;
    }
    if (event instanceof MouseEvent && event.detail > 0) target.blur();
  });

  el.restartBtn.addEventListener("click", () => {
    resetGame();
    el.attackBtn.focus({ preventScroll: true });
  });

  el.quitBtn.addEventListener("click", () => {
    void startNewGame().then(confirmed => { if (!confirmed) el.quitBtn.focus(); });
  });

  el.resetStatsBtn.addEventListener("click", () => {
    closeSettings();
    void resetStats().then(confirmed => { if (!confirmed) { openSettings(); el.resetStatsBtn.focus(); } });
  });

  el.soundToggle.addEventListener("click", () => {
    toggleGlobalMute();
    void unlockAudio();
  });
  el.settingsPanel.addEventListener("change", event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.checked) return;
    if (target.name === "game-theme") setThemePreference(target.value);
    if (target.name === "game-music" || target.name === "game-sfx") {
      setChannelLevel(target.name === "game-music" ? "music" : "sfx", target.value);
      void unlockAudio();
    }
  });

  el.heroNameInput.addEventListener("input", () => {
    updateSetupStartButton();
    persistSetupDraft();
  });
  bindSetupColorPicker();

  let startingFight = false;
  el.setupStartBtn.addEventListener("click", () => {
    if (startingFight) return;
    if (getSetupBlockers().length > 0 || !readHeroNameFromSetup()) {
      showSetupBlockedHint();
      return;
    }
    startingFight = true;
    el.setupStartBtn.disabled = true;
    const done = delayedTransitionStatus(document.getElementById("loading-arena")!);
    void (async () => {
      try {
        await unlockAudio();
        if (!confirmHeroAndStart()) return;
        if (!gameState.foe) {
          await beginGame();
        } else {
          syncBgmForPhase(gameState.phase);
          render();
          persist();
        }
        el.attackBtn.focus({ preventScroll: true });
      } finally {
        done();
        startingFight = false;
        el.setupStartBtn.disabled = false;
      }
    })();
  });
}

export async function beginGame(): Promise<void> {
  const save = loadSave();
  if (save.playerEmoji) {
    applyHeroChoice(
      save.playerEmoji,
      resolveSavedHeroName(save, save.playerEmoji)
    );
  }

  const snapshot = loadSnapshot();
  if (snapshot && snapshot.phase === "combat" && snapshot.foe) {
    applySnapshot(snapshot);
    if (gameState.battleLogHistory.length === 0) {
      logWaveStart();
    }
    showBattleLines([
      { text: "Welcome back — your run was restored.", kind: "info" },
      {
        text: `It's your turn against ${gameState.foe!.name}!`,
        kind: "player",
      },
    ]);
    revealBattleLog();
    render();
    persist();
    syncBgmForPhase("combat");
    return;
  }

  if (snapshot?.phase === "gameover" || snapshot?.phase === "victory") {
    applySnapshot(snapshot);
    applyCombatGateState(blockCombatForScreenEnd(combatGateState()));
    if (snapshot.phase === "victory") {
      if (gameState.battleLogHistory.length === 0) {
        logEndTitle(`Wave ${CAMPAIGN_WAVES} cleared! Total victory!`);
      }
      startVictoryCelebration(
        el.victoryEmojiLayer,
        defeatedVictoryEmojis(gameState.foeOrder, gameState.foeQueue, gameState.deferredFoeIds, gameState.foe),
        gameState.player.emoji
      );
      el.gameOverSummary.textContent = `All ${CAMPAIGN_WAVES} waves cleared. Critterwave legend.`;
    } else {
      if (gameState.battleLogHistory.length === 0) {
        logEndTitle("GAME OVER");
      }
      renderGameOverSummary(snapshot.wave, gameState.isNewRecord);
    }
    syncBgmForPhase(snapshot.phase);
    render();
    return;
  }

  resetGame();
}

export function finishBoot(): void {
  requestAnimationFrame(() => {
    document.body.classList.remove("is-booting");
    if (!el.gameOver.classList.contains("hidden") && !el.gameOver.closest("[inert]")) focusResults();
  });
}

export async function init(): Promise<void> {
  migrateLegacyStorageKey();
  setConfirmActions({
    newRun: applyNewRun,
    clearData: applyClearData,
  });
  try {
    sessionStorage.removeItem(SKIP_EXIT_FLUSH_KEY);
  } catch {
    /* sessionStorage unavailable */
  }

  initColorMode();
  const save = loadSave();
  initAudioFromSave({
    musicLevel: save.musicLevel,
    sfxLevel: save.sfxLevel,
    musicMuted: save.musicMuted,
    sfxMuted: save.sfxMuted,
    soundMuted: save.soundMuted,
  });
  updateSetupSubtitle();
  document.addEventListener("keydown", trapModalTab);
  bindConfirmDialog();
  bindHelpDialog();
  bindRetroScrollbar(el.gameOverBattleLog, document.getElementById("game-over-log-scrollbar"), el.gameOverLog);
  bindRetroScrollbar(el.heroPicker, document.getElementById("hero-picker-scrollbar"));
  bindPanelScrollbar(el.gameShell, "Game scroll position", "game-shell");
  bindPanelScrollbar(el.helpPanel, "Help scroll position", "help-panel");
  bindPanelScrollbar(el.settingsPanel, "Settings scroll position", "settings-panel");
  bindPanelScrollbar(el.confirmPanel, "Confirmation scroll position", "confirm-panel");
  bindPanelScrollbar(document.querySelector<HTMLElement>(".setup-panel"), "Character setup scroll position", "setup-panel");
  bindPanelScrollbar(document.querySelector<HTMLElement>(".game-over-panel"), "Results scroll position", "game-over-panel");
  bindCombatTeachPopupDismissal();
  bindActions();
  bindPageExitPersist();
  bindFooterTeachPopupResize();
  renderRecords();
  restoreHelpDialog();
  bindSettingsDialog();

  const handledDebug = mountDebugHooks();
  if (handledDebug) {
    finishBoot();
    return;
  }

  if (save.setupActive) {
    showSetup();
    finishBoot();
    restorePendingConfirmIfNeeded();
    maybeRunDebugWin();
    return;
  }

  if (!save.playerEmoji) {
    showSetup();
    finishBoot();
    restorePendingConfirmIfNeeded();
    maybeRunDebugWin();
    return;
  }

  applyHeroChoice(
    save.playerEmoji,
    resolveSavedHeroName(save, save.playerEmoji)
  );
  applyHeroColorTheme(resolveHeroColorTheme(save));
  void beginGame();
  finishBoot();
  restorePendingConfirmIfNeeded();
  maybeRunDebugWin();
}

export { unlockAudio };
