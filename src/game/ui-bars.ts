import { xpProgressForDisplay, xpTargetLabelForWave, xpValueTextForWave, type XpDisplayPhase } from "../lib/game-logic.js";
import { el } from "./dom.js";

export function setHpBar(fill: HTMLElement, current: number, max: number): void {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  fill.style.width = `${pct}%`;
}

/** Use the same level target during the fill beat, battle, and resumed runs. */
export function renderXpMeter(wave: number, phase: XpDisplayPhase, full = false): void {
  const { current, max } = xpProgressForDisplay(wave, phase);
  const value = full ? max : current;
  setHpBar(el.xpFill, value, max);
  el.xpText.textContent = xpTargetLabelForWave(wave);
  el.xpBar.setAttribute("aria-valuenow", String(value));
  el.xpBar.setAttribute("aria-valuemax", String(max));
  el.xpBar.setAttribute("aria-valuetext", xpValueTextForWave(wave, value, max));
}
