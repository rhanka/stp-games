/**
 * The screens of the accounts, for whoever opens them: they come alone, when a button asks for one, and never with the first page.
 * `join`: an adult signs in and ends a first visit. `family`: an adult looks after theirs. `device`: a device that nobody holds shows six digits, to become the one of a child.
 */
import './people.css';
import { render } from 'preact';
import { Account } from './Account';
import { Device } from './Device';

export type Screen = 'join' | 'family' | 'device';
/**
 * `passkey`: the sign-in server also takes the passkey of somebody who has an account there already.
 * `inCharge`: the name of the person in charge of the games, shown as plain text in `join` and `family`. Absent or blank: 'the person in charge of the games'.
 */
export interface Options { readonly passkey?: boolean; readonly inCharge?: string }

/** Fills this element, with a title that takes the focus. Gives what closes the screen: what it still waits for then changes nothing. */
export function open(root: HTMLElement, screen: Screen, { passkey = false, inCharge = '' }: Options = {}): () => void {
  render(screen === 'device' ? <Device /> : <Account screen={screen} hasPasskey={passkey} inCharge={inCharge} />, root);
  return () => render(null, root);
}
