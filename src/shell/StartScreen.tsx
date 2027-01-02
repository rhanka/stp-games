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
    let height = 0;
    let bottom = -2;
    const fit = () => {
      if (viewport.scale > 1.01 || typing() || viewport.height <= 0) return;
      const nextHeight = viewport.height;
      const nextBottom = Math.max(0, document.documentElement.clientHeight - viewport.offsetTop - nextHeight);
      const heightChanged = Math.abs(nextHeight - height) >= 2;
      const bottomChanged = Math.abs(nextBottom - bottom) >= 2;
      if (!heightChanged && !bottomChanged) return;
      if (heightChanged) height = nextHeight;
      if (bottomChanged) bottom = nextBottom;
      const tall = height >= 600;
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
    schedule();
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
