import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** Keeps the start controls inside the visible part of a viewport that may extend under browser chrome. */
export function StartScreen({ showcase, children }: { showcase?: boolean; children: ComponentChildren }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const screen = root.current!;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => {
      const bottom = Math.max(0, document.documentElement.clientHeight - viewport.offsetTop - viewport.height);
      screen.style.setProperty('--g-visible-height', `${viewport.height}px`);
      screen.style.setProperty('--g-viewport-bottom', `${bottom}px`);
    };
    fit();
    window.addEventListener('resize', fit);
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      window.removeEventListener('resize', fit);
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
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
