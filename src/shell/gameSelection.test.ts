import { signal } from '@preact/signals';
import { describe, expect, it, vi } from 'vitest';
import type { GameModule, GameOption, GameSelection, Outcome, RoundOptions } from '../core/contract';
import { createSession } from '../core/session';
import { bindSelection } from './gameSelection';
import { createStartForm } from './startForm';
import { views } from './viewStore';

const option = (id: string, values: readonly string[], remember = true): GameOption =>
  ({ id, label: id, choices: values.map((value) => ({ value, label: value })), default: values[0], ...(remember && { remember }) });

const DEFAULTS = { mode: 'classic', vehicle: 'drum', road: 'paris' };
const CLASSIC = { mode: 'classic', vehicle: 'mower', road: 'alps' };
const SPRINT = { mode: 'sprint', vehicle: 'cart', road: 'paris' };
const onlyClassic = ({ mode }: RoundOptions) => mode === 'classic';
const press = { type: 'action', action: 'primary', phase: 'down' } as const;

let games = 0;
/** The form, the session and the chooser of one game page, as in GamePage.tsx. `bind` is one drawing of that page. */
function openPage(rememberSelection?: (options: RoundOptions) => boolean, end?: GameSelection['end']) {
  const id = `game-${++games}`; // the kept choices are told apart by game
  const selection: NonNullable<GameModule['selection']> = {
    options: Object.keys(DEFAULTS), ready: signal({ Panel: () => null, end }), ...(rememberSelection && { rememberSelection }),
  };
  const module: GameModule = {
    meta: {
      id, title: id, summary: '', learning: '', rules: [], players: 1, view: { width: 10, height: 10 },
      options: [option('mode', ['classic', 'sprint'], false), option('vehicle', ['drum', 'mower', 'cart']), option('road', ['paris', 'alps'])],
    },
    selection,
    create() {
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal(''), score: signal(null), outcome, update() {}, render() {}, dispose() {},
        input: () => { outcome.value = { result: 'won', message: 'Gagné' }; },
      };
    },
  };
  const session = createSession(module);
  const form = createStartForm(module.meta, undefined, undefined, new Map());
  const choose = vi.fn(form.choose);
  const open = vi.fn();
  return {
    session, form, choose, open,
    kept: () => views.of(id, ['vehicle', 'road']),
    /** The form of a later visit to the page. */
    reopened: () => createStartForm(module.meta, undefined, undefined, new Map()).options.value,
    bind: () => bindSelection(selection, session, choose, open),
  };
}

describe.each([['no rememberSelection', undefined], ['true', () => true]] as const)('a chooser with %s', (_, remember) => {
  it('remembers each of its options in order, closes, then starts the round', () => {
    const page = openPage(remember);
    page.open.mockImplementation(() => expect(page.session.round()).toBe(0));
    expect(page.bind().start(CLASSIC)).toBe(true);
    expect(page.choose.mock.calls).toEqual(Object.entries(CLASSIC));
    expect(page.open.mock.calls).toEqual([[['']]]);
    expect(page.session.options()).toEqual(CLASSIC);
    expect(page.form.options.value).toEqual(CLASSIC);
    expect(page.kept()).toEqual({ vehicle: 'mower', road: 'alps' });
    expect(page.reopened()).toEqual(CLASSIC);
  });
});

describe('a round whose selection is not remembered', () => {
  it('starts with its options and keeps the earlier choices', () => {
    const remember = vi.fn(onlyClassic);
    const page = openPage(remember);
    page.bind().start(CLASSIC);
    page.session.stop();
    page.choose.mockClear();
    page.open.mockClear();

    expect(page.bind().start(SPRINT)).toBe(true);
    expect(remember).toHaveBeenLastCalledWith(SPRINT);
    expect(page.choose).not.toHaveBeenCalled();
    expect(page.open.mock.calls).toEqual([[['']]]);
    expect(page.session.state.value.phase).toBe('playing');
    expect(page.session.options()).toEqual(SPRINT);

    page.session.stop();
    expect(page.form.options.value).toEqual(CLASSIC);
    expect(page.kept()).toEqual({ vehicle: 'mower', road: 'alps' });
    expect(page.reopened()).toEqual(CLASSIC);
  });

  it('leaves a player who had never chosen without a choice', () => {
    const page = openPage(onlyClassic);
    page.bind().start(SPRINT);
    page.session.stop();
    expect(page.form.options.value).toEqual(DEFAULTS);
    expect(page.kept()).toEqual({});
  });

  it('stays out of the choices in a rematch, and the next classic round is remembered again', () => {
    let again: ((options: RoundOptions) => boolean) | undefined;
    const page = openPage(onlyClassic, (_options, _open, start) => { again = start; return 'end'; });
    page.bind().start(SPRINT);
    page.session.input(press);
    expect(page.session.state.value.phase).toBe('ended');
    expect(page.bind().actions).toBe('end');
    expect(again!(page.session.options())).toBe(true);
    expect(page.session.round()).toBe(2);
    expect(page.session.options()).toEqual(SPRINT);
    expect(page.choose).not.toHaveBeenCalled();

    page.session.stop();
    page.bind().start(CLASSIC);
    expect(page.choose.mock.calls).toEqual(Object.entries(CLASSIC));
    expect(page.kept()).toEqual({ vehicle: 'mower', road: 'alps' });
  });
});

it.each([['remembered', CLASSIC], ['not remembered', SPRINT]])('refuses a late start, with a selection %s, once the player has gone elsewhere', (_, options) => {
  const remember = vi.fn(onlyClassic);
  const page = openPage(remember);
  const late = page.bind();
  page.session.start(DEFAULTS);
  expect(late.start(options)).toBe(false);
  expect(remember).not.toHaveBeenCalled();
  expect(page.choose).not.toHaveBeenCalled();
  expect(page.open).not.toHaveBeenCalled();
  expect(page.session.round()).toBe(1);
  expect(page.session.options()).toEqual(DEFAULTS);
  expect(page.kept()).toEqual({});
});
