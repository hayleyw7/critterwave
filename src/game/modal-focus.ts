const activeModals: HTMLElement[] = [];
const backgroundLocks = new Map<HTMLElement, boolean>();

function restoreBackground(): void {
  for (const [element, original] of backgroundLocks) element.inert = original;
  backgroundLocks.clear();
}

function isolateTopModal(): void {
  restoreBackground();
  let current: HTMLElement | null = activeModals[activeModals.length - 1] ?? null;
  while (current?.parentElement && current !== document.body) {
    for (const sibling of current.parentElement.children) {
      if (sibling === current || !(sibling instanceof HTMLElement)) continue;
      backgroundLocks.set(sibling, sibling.inert);
      sibling.inert = true;
    }
    current = current.parentElement;
  }
}

export function activateModal(modal: HTMLElement): boolean {
  if (activeModals.includes(modal)) return false;
  activeModals.push(modal);
  isolateTopModal();
  return true;
}

export function deactivateModal(modal: HTMLElement): void {
  const index = activeModals.indexOf(modal);
  if (index < 0) return;
  activeModals.splice(index, 1);
  isolateTopModal();
}

export function trapModalTab(event: KeyboardEvent): void {
  if (event.key !== "Tab") return;
  const modal = activeModals[activeModals.length - 1];
  if (!modal || modal.classList.contains("hidden")) return;
  const selector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  const focusable = Array.from(modal.querySelectorAll<HTMLElement>(selector)).filter(el => {
    if (el.tabIndex < 0 || el.closest("[inert]") || el.getClientRects().length === 0) return false;
    if (getComputedStyle(el).visibility === "hidden") return false;
    return !(el instanceof HTMLInputElement && el.type === "radio" && !el.checked);
  });
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  if (!modal.contains(document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && (document.activeElement === first || !focusable.includes(document.activeElement as HTMLElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
