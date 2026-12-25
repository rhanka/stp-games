// What the three screens are made of: a page with its title, one act at a time, fields that take digits alone, and the two closed lists of a nickname.
import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { locale } from '../core/i18n';
import { nicknameFrom, type Nickname, words } from '../duo/words';
import { useSettle } from '../shell/settle';
import { Icon, type IconName } from '../shell/theme/Icon';
import { type Answer, PATIENCE, type Person, type Why } from './calls';
import { texts } from './texts';

/** Its title takes the focus, so that a key still pressed answers nothing. Give each page its own `key`. */
export function Page({ title, children }: { title: string; children: ComponentChildren }) {
  useSettle(title);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => heading.current?.focus(), []);
  return (
    <div class="g-panel g-people">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {children}
    </div>
  );
}

export const nameOf = ({ name }: Person): string => name ?? texts.unnamed;
export const hourOf = (at: number): string => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

interface ButtonProps { children: string; onClick?(): void; isBusy?: boolean; icon?: IconName; label?: string; button?: Ref<HTMLButtonElement> }
/** The one act of a page. It says that it waits, and takes no other press meanwhile. `isShut`: another act of the page waits. */
export const Main = ({ children, onClick, isBusy = false, isShut = false, icon }: ButtonProps & { isShut?: boolean }) => (
  <button type={onClick ? 'button' : 'submit'} class="g-play" aria-disabled={isBusy || isShut} onClick={onClick}>{icon && <Icon name={icon} />}{isBusy ? texts.wait : children}</button>
);
export const Chip = ({ children, onClick, isBusy = false, icon, label, button }: ButtonProps) => (
  <button ref={button} type="button" class="g-chip" aria-disabled={isBusy} aria-label={isBusy ? undefined : label} onClick={onClick}>{icon && <Icon name={icon} />}{children}</button>
);
export const Row = ({ children }: { children: ComponentChildren }) => <div class="g-people-row">{children}</div>;

/** What went wrong, read out at once. `words` takes the place of the usual ones for some causes. */
export const Trouble = ({ why, words: own = {} }: { why: Why | null; words?: Partial<Record<Why, string>> }) => <p role="alert" class="g-people-news">{why && (own[why] ?? texts.why[why])}</p>;

export interface Acting {
  readonly isBusy: boolean;
  readonly why: Why | null;
  /**
   * One at a time: a second tap asks nothing. After a yes the button stays shut until `then` is over, so that no later answer can take the place of this yes.
   * `left`: milliseconds that the person can still wait.
   */
  act<T>(ask: () => Promise<Answer<T>>, then: (value: T, left: number) => unknown, otherwise?: (why: Why) => unknown): Promise<void>;
}

/** `guard`: two acts that have the same one never go together, such as a yes and a no. */
export function useAct(guard?: { current: boolean }): Acting {
  const [state, setState] = useState<{ isBusy: boolean; why: Why | null }>({ isBusy: false, why: null });
  const own = useRef(false);
  const busy = guard ?? own;
  const here = useRef(true);
  useEffect(() => () => { here.current = false; }, []);
  return {
    ...state,
    async act(ask, then, otherwise) {
      if (busy.current) return;
      busy.current = true;
      setState({ isBusy: true, why: null });
      const end = Date.now() + PATIENCE;
      const answer = await ask();
      if (!here.current) return;
      if (answer.ok) await then(answer.value, Math.max(0, end - Date.now()));
      else otherwise?.(answer.why);
      if (!here.current) return;
      busy.current = false;
      setState({ isBusy: false, why: answer.ok ? null : answer.why });
    },
  };
}

/** Calls `look` again and again while the page can be seen, one at a time. */
export function useLook(look: () => Promise<unknown>, ms: number, isOn = true) {
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    if (!isOn) return;
    let timer: ReturnType<typeof setTimeout>;
    let isOver = false;
    const plan = () => {
      timer = setTimeout(async () => {
        if (!document.hidden) await latest.current();
        if (!isOver) plan();
      }, ms);
    };
    plan();
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [isOn, ms]);
}

interface DigitFieldProps { label: string; length: number; value: string; onValue(value: string): void; isSecret?: boolean; note?: string }
/** Digits alone, whatever is typed or pasted: no text can be written in these pages. `isSecret` hides them without a password field, that a browser would offer to keep for the next person. */
export function DigitField({ label, length, value, onValue, isSecret = false, note }: DigitFieldProps) {
  const id = useId();
  return (
    <div class="g-people-field">
      <label for={id}>{label}</label>
      {note !== undefined && <p id={`${id}-note`}>{note}</p>}
      <input
        id={id}
        class={`g-field g-people-digits-${length}${isSecret ? ' g-people-secret' : ''}`}
        type="text"
        inputmode="numeric"
        autocomplete="off"
        aria-describedby={note === undefined ? undefined : `${id}-note`}
        value={value}
        onInput={({ currentTarget }) => {
          const digits = currentTarget.value.replace(/\D/g, '').slice(0, length);
          currentTarget.value = digits;
          onValue(digits);
        }}
      />
    </div>
  );
}

/** Digits to read aloud, in groups of three. A screen reader says them one by one. */
export const Shown = ({ digits }: { digits: string }) => (
  <p class="g-people-shown">
    <span aria-hidden="true">{digits.match(/.{1,3}/g)?.map((group, at) => <span key={at}>{group}</span>)}</span>
    <span class="visually-hidden">{[...digits].join(' ')}</span>
  </p>
);

export const Tick = ({ label, isOn, onChange }: { label: string; isOn: boolean; onChange(isOn: boolean): void }) => {
  const id = useId();
  return <div class="g-people-tick"><input id={id} type="checkbox" checked={isOn} onChange={({ currentTarget }) => onChange(currentTarget.checked)} /><label for={id}>{label}</label></div>;
};

export const isTaken = (nickname: Nickname, taken: readonly (Nickname | null)[]) => taken.some((one) => one?.[0] === nickname[0] && one[1] === nickname[1]);
/** Another one at each call, and none of this family. */
export function drawNickname(taken: readonly (Nickname | null)[]): Nickname {
  const pick = (list: readonly string[]) => Math.floor(Math.random() * list.length);
  for (let tries = 0; ; tries++) {
    const drawn: Nickname = [pick(words.animals), pick(words.traits)];
    if (!isTaken(drawn, taken) || tries > 50) return drawn;
  }
}

/** Two closed lists, in the order of the alphabet: nobody writes a nickname. */
export function NicknameChoice({ value, onValue, taken }: { value: Nickname; onValue(value: Nickname): void; taken: readonly (Nickname | null)[] }) {
  const list = (label: string, all: readonly string[], at: 0 | 1) => (
    <select class="g-field" aria-label={label} value={value[at]} onChange={({ currentTarget }) => onValue(at === 0 ? [Number(currentTarget.value), value[1]] : [value[0], Number(currentTarget.value)])}>
      {all.map((word, place) => ({ word, place })).sort((one, two) => one.word.localeCompare(two.word)).map(({ word, place }) => <option key={place} value={place}>{word}</option>)}
    </select>
  );
  return (
    <>
      <p class="g-people-name" role="status">{nicknameFrom(value)}</p>
      <Row>{list(texts.animal, words.animals, 0)}{list(texts.trait, words.traits, 1)}<Chip icon="again" onClick={() => onValue(drawNickname([...taken, value]))}>{texts.draw}</Chip></Row>
      {isTaken(value, taken) && <p role="alert" class="g-people-news">{texts.taken}</p>}
    </>
  );
}

/** A form of one page: what is typed stays there after any failure, and a press while it waits does nothing. */
export const Form = ({ onSend, children }: { onSend(): void; children: ComponentChildren }) => (
  <form class="g-people-form" onSubmit={(event) => { event.preventDefault(); onSend(); }}>{children}</form>
);

interface SureProps { children: string; question: string; yes: string; icon?: IconName; label?: string; isBusy: boolean; onYes(): void }
/** Asks before what is long to undo. The question takes the place of the button, and the focus; « Annuler » gives both back. */
export function Sure({ children, question, yes, icon, label, isBusy, onYes }: SureProps) {
  const [isAsked, setAsked] = useState<boolean | null>(null);
  const words = useRef<HTMLParagraphElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useSettle(isAsked ? question : null);
  useEffect(() => {
    if (isAsked) words.current?.focus();
    if (isAsked === false) button.current?.focus();
  }, [isAsked]);
  if (!isAsked) return <Chip button={button} icon={icon} label={label} onClick={() => setAsked(true)}>{children}</Chip>;
  return (
    <div class="g-people-sure">
      <p ref={words} tabIndex={-1}>{question}</p>
      <Row><Chip isBusy={isBusy} onClick={onYes}>{isBusy ? texts.wait : yes}</Chip>{!isBusy && <Chip onClick={() => setAsked(false)}>{texts.cancel}</Chip>}</Row>
    </div>
  );
}
