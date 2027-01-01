export interface CarouselOptions {
  index?: number;
  loop?: boolean;
  disabled?: (index: number) => boolean;
  instant?: boolean;
  onPosition?: (position: number, wrapped?: number) => void;
  onSettle?: (index: number) => void;
}

export interface CarouselController {
  go(index: number, how?: 'smooth' | 'instant'): void;
  next(): void;
  previous(): void;
  readonly index: number;
  readonly position: number;
  refresh(): void;
  destroy(): void;
}

export function createCarousel(track: HTMLElement, options: CarouselOptions = {}): CarouselController {
  const view = track.ownerDocument.defaultView!;
  const reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
  const hasScrollEnd = 'onscrollend' in track;
  let items: Element[] = [];
  let selectedItem: Element | undefined;
  let index = -1;
  let target: number | undefined;
  let step = 1;
  let direction = 1;
  let frame = 0;
  let timer = 0;
  let wheelTimer = 0;
  let padFrame = 0, padDirection = 0;
  let lastPosition = NaN;
  let wrapped = 0;
  const instant = () => reducedMotion.matches || options.instant;
  let destroyed = false;
  let touch: { id: number; x: number; y: number; from: number; position: number; grabbed: number; dragging: boolean } | undefined;

  const clamp = (value: number) => Math.max(0, Math.min(value, items.length - 1));
  const position = () => clamp(direction * track.scrollLeft / step);
  function reportPosition() {
    if (frame || destroyed) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      const next = position();
      const turns = wrapped;
      wrapped = 0;
      if (next === lastPosition && !turns) return;
      lastPosition = next;
      if (turns) options.onPosition?.(next, turns);
      else options.onPosition?.(next);
    });
  }

  function settle(item: number) {
    target = undefined;
    selectedItem = items[item];
    if (item === index) return;
    index = item;
    options.onSettle?.(index);
  }

  function move(position: number, behavior: ScrollBehavior) {
    track.scrollTo({ left: position * step * direction, behavior });
    reportPosition();
  }

  function go(item: number, how: 'smooth' | 'instant' = 'smooth') {
    if (destroyed || !Number.isInteger(item) || item < 0 || item >= items.length) return;
    clearTouch();
    if (how === 'instant' || instant() || Math.abs(position() - item) * step < 1) {
      move(item, 'instant');
      settle(item);
    } else {
      target = item;
      move(item, 'smooth');
    }
  }

  function advance(delta: number) {
    const item = (target ?? index) + delta;
    if (item >= 0 && item < items.length) go(item);
    else if (options.loop && items.length > 1) wrap(item);
  }

  function wrap(item: number) {
    if (!instant()) wrapped += item < 0 ? -1 : 1;
    go(item < 0 ? items.length - 1 : 0, 'instant');
  }

  function measure() {
    const [first, second] = items.map((item) => item.getBoundingClientRect().left);
    return Math.abs(second - first) || 1;
  }

  function stop() {
    if (touch?.dragging) return;
    // The browser snaps again at the new size before anyone calls refresh: keep the item, not the old distance.
    if (Math.abs(measure() - step) > 0.5) return refresh();
    settle(items.length ? Math.round(position()) : -1);
  }

  function scroll() {
    reportPosition();
    if (hasScrollEnd) return;
    view.clearTimeout(timer);
    timer = view.setTimeout(stop, 150);
  }

  function key(event: KeyboardEvent) {
    if (event.target !== track || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key) {
      case 'ArrowLeft': advance(-direction); break;
      case 'ArrowRight': advance(direction); break;
      case 'Home': go(0); break;
      case 'End': go(items.length - 1); break;
      default: return;
    }
    event.preventDefault();
  }

  function wheel(event: WheelEvent) {
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if ((!horizontal && !event.shiftKey) || event.ctrlKey || items.length < 2) return;
    const distance = horizontal ? event.deltaX : event.deltaY;
    if (!distance) return;
    event.preventDefault();
    if (!wheelTimer) advance(direction * Math.sign(distance));
    view.clearTimeout(wheelTimer);
    wheelTimer = view.setTimeout(() => { wheelTimer = 0; }, 140);
  }

  function readPad() {
    const pad = Array.from(view.navigator?.getGamepads?.() ?? []).find(pad => pad?.mapping === 'standard');
    const axis = pad?.axes[0] ?? 0;
    const next = pad?.buttons[14]?.pressed || axis < -0.65 ? -1 : pad?.buttons[15]?.pressed || axis > 0.65 ? 1 : 0;
    if (next && next !== padDirection && track === track.ownerDocument.activeElement) advance(direction * next);
    padDirection = next;
    padFrame = pad && !destroyed ? view.requestAnimationFrame(readPad) : 0;
  }

  function connectPad() {
    if (!padFrame) padFrame = view.requestAnimationFrame(readPad);
  }

  function startTouch(event: PointerEvent) {
    if (event.pointerType !== 'touch' || !event.isPrimary || items.length < 2) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY, from: target ?? index,
      position: 0, grabbed: 0, dragging: false };
  }

  function dragTouch(event: PointerEvent) {
    if (event.pointerId !== touch?.id) return;
    const distance = direction * (touch.x - event.clientX);
    if (!touch.dragging) {
      const vertical = Math.abs(event.clientY - touch.y);
      if (vertical >= 10 && vertical > Math.abs(distance)) {
        touch = undefined;
        return;
      }
      if (Math.abs(distance) < Math.max(10, vertical)) return;
      touch.position = position();
      touch.grabbed = distance;
      touch.dragging = true;
      track.setPointerCapture(event.pointerId);
      track.setAttribute('data-carousel-dragging', '');
      if (!instant()) move(touch.position, 'instant');
      return;
    }
    // Native touch momentum can pass an adjacent snap point on a fast flick.
    const progress = Math.max(-1, Math.min(1, (distance - touch.grabbed) / step));
    if (!instant()) move(clamp(touch.position + progress), 'instant');
  }

  function clearTouch() {
    const previous = touch;
    touch = undefined;
    if (!previous?.dragging) return;
    track.removeAttribute('data-carousel-dragging');
    if (track.hasPointerCapture(previous.id)) track.releasePointerCapture(previous.id);
  }

  function endTouch(event: PointerEvent) {
    // The transfer from a touched child to the track also emits lostpointercapture.
    if (event.pointerId !== touch?.id || (event.type === 'lostpointercapture' && event.target !== track)) return;
    const { from, x, dragging } = touch;
    clearTouch();
    if (!dragging) return;
    const distance = direction * (x - event.clientX);
    const delta = event.type === 'pointerup' && Math.abs(distance) >= Math.min(48, step * 0.2)
      ? Math.sign(distance) : 0;
    const item = from + delta;
    if (options.loop && item !== clamp(item)) wrap(item);
    else go(clamp(item));
  }

  function refresh() {
    if (destroyed) return;
    clearTouch();
    wrapped = 0;
    view.clearTimeout(timer);
    items = Array.from(track.children);
    const { disabled } = options;
    if (disabled) items.forEach((item, i) => item.setAttribute('aria-disabled', String(disabled(i))));
    direction = view.getComputedStyle(track).direction === 'rtl' ? -1 : 1;
    step = measure();
    const retained = selectedItem ? items.indexOf(selectedItem) : -1;
    const wanted = retained >= 0 ? retained : index >= 0 ? index : options.index ?? 0;
    const item = items.length ? Math.round(clamp(wanted)) || 0 : -1;
    move(Math.max(0, item), 'instant');
    settle(item);
  }

  const changeMotion = () => {
    if (instant() && target !== undefined) go(target, 'instant');
  };
  reducedMotion.addEventListener?.('change', changeMotion);
  track.addEventListener('scroll', scroll, { passive: true });
  track.addEventListener('scrollend', stop);
  track.addEventListener('keydown', key);
  track.addEventListener('wheel', wheel, { passive: false });
  if (typeof view.navigator?.getGamepads === 'function') {
    view.addEventListener('gamepadconnected', connectPad);
    connectPad();
  }
  track.addEventListener('pointerdown', startTouch);
  track.addEventListener('pointermove', dragTouch);
  track.addEventListener('pointerup', endTouch);
  track.addEventListener('pointercancel', endTouch);
  track.addEventListener('lostpointercapture', endTouch);
  refresh();

  return {
    go,
    next: () => advance(1),
    previous: () => advance(-1),
    get index() { return index; },
    get position() { return position(); },
    refresh,
    destroy() {
      destroyed = true;
      reducedMotion.removeEventListener?.('change', changeMotion);
      clearTouch();
      view.cancelAnimationFrame(frame);
      view.clearTimeout(timer);
      view.clearTimeout(wheelTimer);
      view.cancelAnimationFrame(padFrame);
      view.removeEventListener?.('gamepadconnected', connectPad);
      track.removeEventListener('scroll', scroll);
      track.removeEventListener('scrollend', stop);
      track.removeEventListener('keydown', key);
      track.removeEventListener('wheel', wheel);
      track.removeEventListener('pointerdown', startTouch);
      track.removeEventListener('pointermove', dragTouch);
      track.removeEventListener('pointerup', endTouch);
      track.removeEventListener('pointercancel', endTouch);
      track.removeEventListener('lostpointercapture', endTouch);
    },
  };
}
