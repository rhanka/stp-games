import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useSettle } from '../shell/settle';
import { Icon } from '../shell/theme/Icon';
import { texts } from './texts';

export const Alone = ({ onClick, children }: { onClick(): void; children: string }) => (
  <button type="button" class="g-chip" onClick={onClick}><Icon name="play" />{children}</button>
);

/**
 * A page of text and buttons. Its title takes the focus, so that a key still pressed answers nothing. `isAlone`: it comes from an address and not from a button, so nobody still aims at
 * what was there before, and the first press counts.
 */
export function Sheet({ title, onBack, isAlone = false, children }: { title: string; onBack(): void; isAlone?: boolean; children: ComponentChildren }) {
  useSettle(isAlone ? null : 'duo');
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => heading.current?.focus(), []);
  return (
    <main class="g-theme g-duo-page">
      <div class="g-bar"><button type="button" class="g-round" onClick={onBack}><Icon name="back" /><span class="visually-hidden">{texts.back}</span></button></div>
      <div class="g-panel">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {children}
      </div>
    </main>
  );
}
