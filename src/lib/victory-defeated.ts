import type { FoeTemplate, WaveFoe } from "./game-logic.js";

/** The active queue advances on each defeat or flee, but the final defeated
 * foe is still its head when the victory snapshot is saved. Use the original
 * order prefix and exclude skips to recover actual defeated critters on reload.
 */
export function defeatedVictoryEmojis(
  order: readonly Pick<FoeTemplate, "id" | "emoji">[],
  remainingIds: readonly string[],
  skippedIds: readonly string[],
  finalFoe: Pick<WaveFoe, "id" | "hp"> | null,
): string[] {
  if (!finalFoe || finalFoe.hp > 0) return [];
  const finalIndex = order.findIndex((foe) => foe.id === finalFoe.id);
  if (finalIndex < 0) return [];

  const remaining = new Set(remainingIds);
  const skipped = new Set(skippedIds);
  const defeated = order.slice(0, finalIndex + 1).filter(
    (foe) => !skipped.has(foe.id) &&
      (foe.id === finalFoe.id || !remaining.has(foe.id))
  );

  return [...new Set(defeated.map((foe) => foe.emoji))];
}
