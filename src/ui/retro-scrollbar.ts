/** Native content scrolling plus a shared, minimum-size pointer target. */
export function bindRetroScrollbar(list: HTMLElement, track: HTMLElement | null, details?: HTMLDetailsElement, prepare?: () => void): void {
  const thumb = track?.querySelector<HTMLElement>(".retro-scrollbar-thumb");
  if (!track || !thumb || !list.parentElement) return;
  const maxScroll = () => Math.max(0, list.scrollHeight - list.clientHeight);

  function update(): void {
    if (!track || !thumb) return;
    const overflow = getComputedStyle(list).overflowY;
    track.hidden = (details !== undefined && !details.open) || (overflow !== "auto" && overflow !== "scroll") || list.clientHeight === 0 || maxScroll() <= 0;
    if (track.hidden) return;
    const trackHeight = track.clientHeight;
    const range = maxScroll();
    const size = Math.min(trackHeight, Math.max(44, trackHeight * list.clientHeight / list.scrollHeight));
    const progress = range > 0 ? Math.max(0, Math.min(1, list.scrollTop / range)) : 0;
    thumb.style.height = `${size}px`;
    thumb.style.top = `${(trackHeight - size) * progress}px`;
    track.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
  }

  function refresh(): void {
    prepare?.();
    update();
  }

  list.parentElement.classList.add("has-custom-scrollbar");
  list.classList.add("retro-scroll-content");
  list.addEventListener("scroll", update, { passive: true });
  details?.addEventListener("toggle", refresh);
  window.addEventListener("resize", refresh);
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(refresh);
    observer.observe(list);
  }
  if (typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(refresh);
    observer.observe(list, { childList: true, subtree: true, characterData: true });
  }
  refresh();

  let pointer: number | null = null;
  let gripOffset = 0;
  let startScroll = 0;
  let moved = false;
  function moveTo(clientY: number): void {
    if (!track || !thumb) return;
    const travel = track.clientHeight - thumb.offsetHeight;
    if (travel <= 0) return;
    const position = clientY - track.getBoundingClientRect().top - gripOffset;
    list.scrollTop = Math.max(0, Math.min(1, position / travel)) * maxScroll();
    update();
  }
  track.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointer !== null || track.hidden) return;
    event.preventDefault();
    const rect = thumb.getBoundingClientRect();
    gripOffset = event.clientY >= rect.top && event.clientY <= rect.bottom
      ? event.clientY - rect.top : rect.height / 2;
    pointer = event.pointerId;
    startScroll = list.scrollTop;
    moved = false;
    track.setPointerCapture(pointer);
    track.focus({ preventScroll: true });
  });
  track.addEventListener("pointermove", event => {
    if (pointer === event.pointerId) {
      moved = true;
      moveTo(event.clientY);
    }
  });
  const endDrag = (event: PointerEvent) => {
    if (pointer === event.pointerId) pointer = null;
  };
  track.addEventListener("pointerup", event => {
    event.stopPropagation();
    if (pointer === event.pointerId && !moved) moveTo(event.clientY);
    endDrag(event);
  });
  track.addEventListener("click", event => event.stopPropagation());
  track.addEventListener("pointercancel", event => {
    if (pointer === event.pointerId) {
      list.scrollTop = startScroll;
      update();
    }
    endDrag(event);
  });
  track.addEventListener("lostpointercapture", endDrag);
  track.addEventListener("keydown", event => {
    let next = list.scrollTop;
    switch (event.key) {
      case "ArrowUp": next -= 40; break;
      case "ArrowDown": next += 40; break;
      case "PageUp": next -= list.clientHeight; break;
      case "PageDown": next += list.clientHeight; break;
      case "Home": next = 0; break;
      case "End": next = maxScroll(); break;
      default: return;
    }
    event.preventDefault();
    list.scrollTop = next;
    update();
  });
}

/** Reuse the same control for modal panels that sometimes need a scroll
 * fallback. The track is a sibling, so it stays stationary as content moves. */
export function bindPanelScrollbar(panel: HTMLElement | null, label: string, id: string): void {
  const parent = panel?.parentElement;
  if (!panel || !parent) return;
  panel.id ||= id;
  const track = document.createElement("div");
  track.className = "retro-scrollbar retro-panel-scrollbar";
  track.id = `${panel.id}-scrollbar`;
  track.hidden = true;
  track.tabIndex = 0;
  track.setAttribute("role", "scrollbar");
  track.setAttribute("aria-label", label);
  track.setAttribute("aria-controls", panel.id);
  track.setAttribute("aria-orientation", "vertical");
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", "100");
  track.setAttribute("aria-valuenow", "0");
  const thumb = document.createElement("span");
  thumb.className = "retro-scrollbar-thumb";
  thumb.setAttribute("aria-hidden", "true");
  track.append(thumb);
  parent.append(track);

  const prepare = () => {
    panel.classList.remove("retro-panel-overflow");
    const base = getComputedStyle(panel);
    if ((base.overflowY !== "auto" && base.overflowY !== "scroll") || !panel.clientHeight || panel.scrollHeight <= panel.clientHeight) return;
    panel.style.setProperty("--retro-panel-padding", base.paddingInlineEnd);
    panel.classList.add("retro-panel-overflow");
    const rect = panel.getBoundingClientRect();
    const borderLeft = Number.parseFloat(base.borderLeftWidth) || 0;
    const borderRight = Number.parseFloat(base.borderRightWidth) || 0;
    const borderTop = Number.parseFloat(base.borderTopWidth) || 0;
    const left = rect.right - borderRight - 24;
    track.style.left = `${Math.max(rect.left + borderLeft, left)}px`;
    track.style.top = `${rect.top + borderTop}px`;
    track.style.height = `${panel.clientHeight}px`;
  };
  bindRetroScrollbar(panel, track, undefined, prepare);
}
