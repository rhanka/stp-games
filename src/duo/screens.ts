/**
 * The screens of the accounts, as the pages open them: src/people/. They come when a button asks for one, never with the pages.
 * `join`: an adult begins. `family`: an adult looks after theirs. `device`: a device that nobody holds shows its digits, to become the one of a child.
 */
export type Screen = 'join' | 'family' | 'device';

export interface Screens {
  /** Fills this element, with a title of its own that takes the focus. Gives what to call when the player goes back, if anything has to stop. */
  open(root: HTMLElement, screen: Screen): (() => void) | void;
}
