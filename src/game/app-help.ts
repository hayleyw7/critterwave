import { HELP_OPEN_KEY } from "./constants.js";
import { el } from "./dom.js";
import { activateModal, deactivateModal } from "./modal-focus.js";

export function openHelp(): void {
  el.helpOverlay.classList.remove("hidden");
  activateModal(el.helpOverlay);
  try {
    sessionStorage.setItem(HELP_OPEN_KEY, "1");
  } catch {
    /* sessionStorage unavailable */
  }
  el.helpClose.focus();
}

export function closeHelp(): void {
  el.helpOverlay.classList.add("hidden");
  deactivateModal(el.helpOverlay);
  try {
    sessionStorage.removeItem(HELP_OPEN_KEY);
  } catch {
    /* sessionStorage unavailable */
  }
  el.helpBtn.focus();
}

export function restoreHelpDialog(): void {
  try {
    if (sessionStorage.getItem(HELP_OPEN_KEY) === "1") {
      openHelp();
    }
  } catch {
    /* sessionStorage unavailable */
  }
}

export function isHelpBackdropTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) {
    return false;
  }
  return !el.helpPanel.contains(target);
}

export function dismissHelpFromBackdrop(event: Event): void {
  if (el.helpOverlay.classList.contains("hidden")) {
    return;
  }
  if (!isHelpBackdropTarget(event.target)) {
    return;
  }
  if (event instanceof PointerEvent && event.button !== 0) {
    return;
  }
  event.preventDefault();
  closeHelp();
}

export function bindHelpDialog(): void {
  el.helpBtn.addEventListener("click", openHelp);
  el.helpClose.addEventListener("click", closeHelp);
  el.helpOverlay.addEventListener("click", dismissHelpFromBackdrop);
  el.helpOverlay.addEventListener("pointerup", dismissHelpFromBackdrop);

  document.addEventListener("keydown", (event) => {
    if (el.helpOverlay.classList.contains("hidden")) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeHelp();
    }
  });
}

const SETTINGS_OPEN_KEY = "critterwave-settings-open";

export function openSettings(): void {
  el.settingsOverlay.classList.remove("hidden");
  activateModal(el.settingsOverlay);
  try { sessionStorage.setItem(SETTINGS_OPEN_KEY, "1"); } catch { /* unavailable */ }
  el.settingsClose.focus();
}

export function closeSettings(): void {
  el.settingsOverlay.classList.add("hidden");
  deactivateModal(el.settingsOverlay);
  try { sessionStorage.removeItem(SETTINGS_OPEN_KEY); } catch { /* unavailable */ }
  el.settingsBtn.focus();
}

export function bindSettingsDialog(): void {
  el.settingsBtn.addEventListener("click", openSettings);
  el.settingsClose.addEventListener("click", closeSettings);
  el.settingsOverlay.addEventListener("click", event => { if (event.target === el.settingsOverlay) closeSettings(); });
  document.addEventListener("keydown", event => {
    if (el.settingsOverlay.classList.contains("hidden")) return;
    if (event.key === "Escape") { event.preventDefault(); closeSettings(); }
  });
  try { if (sessionStorage.getItem(SETTINGS_OPEN_KEY) === "1" && el.helpOverlay.classList.contains("hidden")) openSettings(); } catch { /* unavailable */ }
}
