import {
  applyPlayerStatsForWave,
  buildFoeOrder as buildFoeOrderForHero,
  makeFoeFromQueueHead,
  pickFoeFromOrder,
  refreshWaveFoeFromTemplate,
  restoreFoeOrder as restoreFoeOrderForHero,
} from "../lib/game-logic.js";
import { isColorThemeId } from "../lib/color-themes.js";
import { FOES } from "./data.js";
import type { Enemy, FoeColorTheme, FoeTemplate, GameSnapshot } from "./types.js";
import { gameState } from "./state.js";

export function normalizeFoeColorTheme(theme: string | undefined): FoeColorTheme {
  if (theme && isColorThemeId(theme)) {
    return theme;
  }
  return "amber";
}

export function buildFoeOrder(heroEmoji: string): FoeTemplate[] {
  return buildFoeOrderForHero(FOES, heroEmoji);
}

export function restoreFoeQueueState(
  snapshot: GameSnapshot,
  order: FoeTemplate[]
): { queue: string[]; deferred: string[] } {
  const ids = order.map(foe => foe.id);
  const allowed = new Set(ids);
  const current = snapshot.foe?.id;
  const skipped = [...new Set(snapshot.deferredFoeIds ?? [])]
    .filter(id => allowed.has(id) && id !== current);
  const skippedSet = new Set(skipped);
  const start = current && allowed.has(current)
    ? ids.indexOf(current)
    : Math.min(Math.max(0, snapshot.wave - 1), ids.length - 1);
  const savedQueue = snapshot.foeQueueIds?.length ? snapshot.foeQueueIds : ids.slice(start);
  const remaining = [...new Set(savedQueue)].filter(id => allowed.has(id) && !skippedSet.has(id));
  const queue = current && allowed.has(current)
    ? [current, ...remaining.filter(id => id !== current)]
    : remaining;
  return { queue, deferred: skipped };
}

export function spawnFoeFromQueue(): Enemy {
  return makeFoeFromQueueHead(gameState.foeQueue, gameState.foeOrder, gameState.wave);
}

export function syncPlayerForCurrentWave(options?: {
  healToMax?: boolean;
  grantMaxHpIncrease?: boolean;
}): number {
  const next = applyPlayerStatsForWave(gameState.wave, gameState.player, options);
  gameState.player.hp = next.hp;
  gameState.player.maxHp = next.maxHp;
  gameState.player.attack = next.attack;
  return next.level;
}

export function refreshFoeStatsPreservingHp(): void {
  const currentFoe = gameState.foe;
  if (!currentFoe || gameState.foeOrder.length === 0) {
    return;
  }
  const template =
    gameState.foeOrder.find((entry) => entry.id === currentFoe.id) ??
    pickFoeFromOrder(gameState.foeOrder, gameState.wave);
  const refreshed = refreshWaveFoeFromTemplate(currentFoe.hp, template, gameState.wave);
  currentFoe.maxHp = refreshed.maxHp;
  currentFoe.attack = refreshed.attack;
  currentFoe.level = refreshed.level;
  currentFoe.hp = refreshed.hp;
}

export function restoreFoeOrder(ids: string[] | undefined, heroEmoji: string): FoeTemplate[] {
  return restoreFoeOrderForHero(ids, heroEmoji, FOES);
}
