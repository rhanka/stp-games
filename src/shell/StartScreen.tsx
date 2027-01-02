import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

function typing() {
  const field = document.activeElement;
  return field instanceof HTMLElement && (field.isContentEditable || field instanceof HTMLTextAreaElement
    || (field instanceof HTMLInputElement && ['text', 'search', 'email', 'password', 'url', 'tel', 'number'].includes(field.type)));
}

/** Keeps the start controls inside the visible part of a viewport that may extend under browser chrome. */
export function StartScreen({ showcase, children }: { showcase?: boolean; children: ComponentChildren }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const screen = root.current!;
    const viewport = window.visualViewport;
    if (!viewport) return;
    let frame: number | undefined;
    let fitAgain = false;
    const layout = document.documentElement;
    let width = layout.clientWidth;
    let height = 0;
    let bottom = 0;
    let tall: boolean | undefined;
    const fit = () => {
      const nextHeight = viewport.height;
      const widthChanged = width !== layout.clientWidth;
      if (viewport.scale > 1.01 || nextHeight <= 0
        || (!widthChanged && nextHeight < (height || layout.clientHeight) && typing())) return;
      width = layout.clientWidth;
      const nextBottom = Math.max(0, layout.clientHeight - viewport.offsetTop - nextHeight);
      // A folding browser bar should not switch the arrangement near 600px.
      const nextTall = tall === undefined || widthChanged || Math.abs(nextHeight - 600) > 80 ? nextHeight >= 600 : tall;
      const heightChanged = Math.abs(nextHeight - height) >= 2;
      const bottomChanged = Math.abs(nextBottom - bottom) >= 2;
      if (!heightChanged && !bottomChanged && nextTall === tall) return;
      if (heightChanged) height = nextHeight;
      if (bottomChanged) bottom = nextBottom;
      tall = nextTall;
      screen.style.cssText = `
        --g-visible-height: ${height}px;
        --g-tall-start: ${Number(tall)};
        --g-dock-position: ${tall ? 'relative' : 'fixed'};
        --g-dock-bottom: ${tall ? 'auto' : `${bottom}px`};
      `;
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        fit();
        if (fitAgain) {
          fitAgain = false;
          schedule();
        }
      });
    };
    const resize = () => {
      fitAgain = true;
      schedule();
    };
    fit();
    window.addEventListener('resize', resize);
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', schedule);
    document.addEventListener('focusout', resize);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', schedule);
      document.removeEventListener('focusout', resize);
    };
  }, []);
  return <main ref={root} class={showcase ? 'g-theme g-start g-exhibit' : 'g-theme g-start'}>{children}</main>;
}

/** A dense scene can scroll in its own space above the dock. */
export function StartOpening({ children }: { children: ComponentChildren }) {
  const opening = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const frame = opening.current!;
    const scene = view.current?.firstElementChild;
    if (!scene) return;
    const fit = () => frame.toggleAttribute('data-scrollable', scene.getBoundingClientRect().height > frame.getBoundingClientRect().height);
    const resize = new ResizeObserver(fit);
    resize.observe(frame);
    resize.observe(scene);
    fit();
    return () => resize.disconnect();
  }, []);
  return <div class="g-opening" ref={opening}><div class="g-opening-view" ref={view}>{children}</div></div>;
}
