import {
  playerLevelForWave,
} from "../lib/game-logic.js";
import { stopVictoryCelebration } from "../ui/victory-celebration.js";
import { silenceBattleAnnouncements, renderGameOverBattleLog } from "./battle-log.js";
import { applyFoeColorTheme, applyHeroColorTheme } from "./colors.js";
import { el } from "./dom.js";
import { activateModal, deactivateModal } from "./modal-focus.js";
import { syncFirstHypeFlashes, renderHypeMeter } from "./hype-ui.js";
import { gameState } from "./state.js";
import { canFleeCurrentWave, getCampaignLength, getEffectiveAttack, getEffectiveFoeAttack } from "./stats.js";
import { syncCombatHintClasses } from "./teach-popups.js";
import { renderRecords } from "./theme.js";
import { renderXpMeter, setHpBar } from "./ui-bars.js";

export function canBeDefeatedByNextHit(hp: number, incomingAttack: number): boolean {
  return hp > 0 && incomingAttack >= hp;
}

function syncHealthWarning(bar: Element | null, hp: number, maxHp: number, incomingAttack: number): void {
  if (!bar) return;
  const lethal = canBeDefeatedByNextHit(hp, incomingAttack);
  bar.classList.toggle("hp-low", lethal);
  bar.setAttribute("aria-valuenow", String(hp));
  bar.setAttribute("aria-valuemax", String(maxHp));
  bar.setAttribute("aria-valuetext", `${hp} of ${maxHp} HP${lethal ? ", vulnerable to the next hit" : ""}`);
}

export function renderHeroSprite(): void {
  el.playerEmoji.textContent = gameState.player.emoji;
  el.playerEmoji.setAttribute("aria-label", gameState.player.name);
  el.playerName.textContent = gameState.player.name.toUpperCase();
}

export function focusResults(): void {
  // Focus the non-interactive heading to prioritize results over queued combat
  // speech. The dialog alone carries the score description.
  if (document.activeElement !== el.gameOverTag && !el.gameOver.closest("[inert]")) {
    el.gameOverTag.focus({ preventScroll: true });
  }
}

export function render(): void {
  renderRecords();
  applyHeroColorTheme(gameState.heroColorTheme);
  renderHeroSprite();
  el.waveBanner.textContent = `Wave ${Math.min(gameState.wave, getCampaignLength())} / ${getCampaignLength()}`;
  const inEndScreen = gameState.phase === "gameover" || gameState.phase === "victory";
  el.turnLabel.textContent = inEndScreen ? "-" : String(gameState.turn);
  renderXpMeter(gameState.wave, gameState.phase);

  setHpBar(el.playerHpFill, gameState.player.hp, gameState.player.maxHp);
  el.playerHpText.textContent = `${gameState.player.hp}/${gameState.player.maxHp}`;
  el.playerLevel.textContent = String(playerLevelForWave(gameState.wave));
  el.playerAttack.textContent = String(getEffectiveAttack());
  renderHypeMeter(
    el.playerHypeWrap,
    el.playerStatus,
    el.playerHypeBar,
    el.playerHypeFill,
    el.playerBuff,
    gameState.hypeLevel,
    "player"
  );

  const playerHpBar = el.playerPanel.querySelector(".hp-bar");
  syncHealthWarning(playerHpBar, gameState.player.hp, gameState.player.maxHp, getEffectiveFoeAttack());

  if (gameState.foe && !gameState.suppressFoePanelRender) {
    applyFoeColorTheme(gameState.foeColorTheme);
    el.foeName.textContent = gameState.foe.name.toUpperCase();
    el.foeLevel.textContent = String(gameState.foe.level);
    el.foeAttack.textContent = String(getEffectiveFoeAttack());
    renderHypeMeter(
      el.foeHypeWrap,
      el.foeStatus,
      el.foeHypeBar,
      el.foeHypeFill,
      el.foeBuff,
      gameState.foeHypeLevel,
      "foe"
    );
    el.foeEmoji.textContent = gameState.foe.emoji;
    el.foeEmoji.setAttribute("aria-label", gameState.foe.name);
    setHpBar(el.foeHpFill, gameState.foe.hp, gameState.foe.maxHp);
    el.foeHpText.textContent = `${gameState.foe.hp}/${gameState.foe.maxHp}`;
    const foeHpBar = el.foePanel.querySelector(".hp-bar");
    syncHealthWarning(foeHpBar, gameState.foe.hp, gameState.foe.maxHp, getEffectiveAttack());
  } else {
    el.foeStatus.classList.remove("hype-full");
  }

  if (gameState.phase !== "victory") {
    stopVictoryCelebration(el.victoryEmojiLayer);
  }
  if (!inEndScreen) deactivateModal(el.gameOver);
  el.gameOver.classList.toggle("game-victory", gameState.phase === "victory");
  el.gameOverTag.textContent = gameState.phase === "victory" ? "YOU WIN!" : "GAME OVER";
  el.restartLabel.textContent = gameState.phase === "victory" ? "Play Again?" : "Try Again?";
  el.gameOverLog.open = false;
  renderGameOverBattleLog();
  if (inEndScreen) {
    // Stop pending combat status updates before exposing the fully populated dialog.
    silenceBattleAnnouncements();
    el.gameOver.classList.remove("hidden");
    const opened = activateModal(el.gameOver);
    if (opened && !document.body.classList.contains("is-booting")) focusResults();
  } else {
    el.gameOver.classList.add("hidden");
  }
  el.actions.classList.toggle("hidden", inEndScreen);
  const runBtn = el.runBtn as HTMLButtonElement;
  runBtn.disabled = !canFleeCurrentWave();
  runBtn.title = runBtn.disabled
    ? (gameState.wave >= getCampaignLength() ? "No fleeing the final foe" : "All remaining foes are needed to win")
    : "Skip this foe permanently";
  syncFirstHypeFlashes();
  syncCombatHintClasses();
  gameState.suppressTeachFlashesThisRender = false;
}
