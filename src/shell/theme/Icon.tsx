/// <reference types="vite/client" />
import sheet from './icons.svg?raw';

let placed = false;

/** Puts the drawings of icons.svg in the page, once, out of sight: every icon is a reference to one of them. */
export function placeIcons() {
  if (placed) return;
  placed = true;
  const holder = document.createElement('div');
  holder.className = 'g-icons';
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = sheet; // a file of this repository, never a text of a player
  document.body.prepend(holder);
}

export type IconName =
  | 'add' | 'adult' | 'again' | 'az' | 'back' | 'base' | 'check' | 'close' | 'down' | 'effects' | 'games' | 'home' | 'install' | 'leave' | 'music' | 'mute' | 'next' | 'options'
  | 'pause' | 'pin' | 'play' | 'recent' | 'rules' | 'search' | 'shapes' | 'share' | 'sound' | 'star' | 'time' | 'turn-left' | 'turn-right' | 'up' | 'help' | 'voice';

/** Decorative: the word is beside it, or hidden in the same button. */
export function Icon({ name }: { name: IconName }) {
  return <svg class="g-icon" viewBox="0 0 24 24" aria-hidden="true"><use href={`#i-${name}`} /></svg>;
}

export function StarIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#star" /></svg>;
}

type Face = 'smile' | 'joy' | 'calm' | 'think' | 'sleep' | 'wink' | 'meh';
const HEIGHT = { s: 29, m: 17, l: 9 } as const;

/** One of the three pawns of the house: small and pink, medium and yellow, large and blue with a crown. */
export function Pawn({ size, face = 'smile' }: { size: 's' | 'm' | 'l'; face?: Face }) {
  return (
    <svg class={`g-pawn g-pawn-${size}`} viewBox="0 0 64 84" aria-hidden="true">
      <use href={`#pawn-${size}`} />
      <use href={`#f-${face}`} x="16" y={HEIGHT[size]} width="32" height="32" />
    </svg>
  );
}
