// The screens of the time limits in a minimal page: what an adult changes, and what a child reads.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameMeta, GameModule, Outcome } from '../../core/contract';
import type { Session } from '../../core/session';
import { all, choose, click, field, installPage, one, page, submit, type } from '../testPage';

/** The session of the canvas on the page. */
let shown: Session;
vi.mock('../GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));

installPage();
const { learning } = await import('../learning/store');
const { ParentsPage } = await import('../learning/ParentsPage');
const { openSettings } = await import('../learning/openSettings');
const { GamePage } = await import('../GamePage');
const { QuietNow } = await import('./TimeText');
const { Shelf } = await import('../catalogue/Shelf');
const { Hero } = await import('../catalogue/Hero');
const { play } = await import('./limits');
const { fr } = (await import('./texts')).texts;
const { fr: other } = (await import('../learning/texts')).texts;

const at = (hours: number, minutes = 0, day = 22) => new Date(2026, 11, day, hours, minutes).getTime();
const NOON = at(12);

/** A round is won with `up`. */
function game(id: string, part: Partial<GameMeta> = {}): GameModule {
  return {
    meta: { id, title: `Jeu ${id}`, summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 }, energy: 'calm', ...part },
    create() {
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal('En jeu'), score: signal(null), outcome, update: () => {}, render: () => {}, dispose: () => {},
        input: (event) => { if (event.type === 'action' && event.action === 'up') outcome.value = { result: 'won', message: 'Fin' }; },
      };
    },
  };
}
const kart = game('kart', { energy: 'very-lively', endless: true });
const snake = game('snake', { energy: 'lively' });
const chess = game('chess', { educational: true });
const cards = game('cards');
const games = [cards, chess, kart, snake];

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const text = () => page.root.textContent;
const push = (label: string) => act(() => { click(one('button', label)); });
const tick = (label: string, on: boolean) => act(() => {
  field(label).checked = on;
  field(label).dispatchEvent(new Event('change'));
});
const settings = () => learning.state.value.limits.settings;
const turnOn = (part: Partial<ReturnType<typeof settings>> = {}) =>
  learning.limit((limits) => ({ ...limits, settings: { ...limits.settings, on: true, ...part } }));
const played = (module: GameModule, minutes: number, end = Date.now()) =>
  learning.limit((limits) => play(limits, module.meta, minutes * 60, 0, end));
/** Active seconds of the round on the page, then its end. */
const round = (seconds: number) => act(() => {
  for (let i = 0; i < seconds; i++) {
    vi.setSystemTime(Date.now() + 1000);
    shown.tick(1);
  }
  shown.input({ type: 'action', action: 'up', phase: 'down' });
});
async function openParents() {
  await act(() => { openSettings(); });
  await show(h(ParentsPage, { games }));
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  learning.erase();
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('shows nothing about limits before the question for adults, then turns them on with the balanced choice', async () => {
  await show(h(ParentsPage, { games }));
  expect(text()).not.toContain(fr.on);
  expect(text()).toContain('Un vrai contrôle parental demande un compte.');
  expect(text()).toContain('Le choix « Jeux pour… » change l’ordre des jeux et l’apparence du site, jamais les limites de temps ni le mode éducatif.');
  expect(text()).toContain(other.settings.limits);
  await show(null);

  await openParents();
  expect(text()).not.toContain(fr.presets);
  await tick(fr.on, true);
  expect(settings().on).toBe(true);
  expect(learning.state.value.settings.on).toBe(false); // the educational mode is something else
  expect(field(fr.preset.balanced).checked).toBe(true);
  for (const said of [
    fr.summary.goVery(20), fr.summary.goLively(30), fr.summary.rest(10), fr.summary.very(30), fr.summary.lively(45), fr.summary.calm,
    'Pas de jeu tonique ni très tonique de 19 h 30, une heure avant le coucher, à 7 h.', fr.proposals, fr.guide, other.settings.saved,
  ]) expect(text()).toContain(said);
});

it('changes the rules with a ready choice, and leaves the bedtime and the games as they were', async () => {
  turnOn({ bed: 1260, games: { snake: { energy: 'calm' } } });
  await openParents();
  await act(() => { choose(fr.preset.strict); });
  expect(settings()).toMatchObject({ on: true, goVery: 15, together: 30, bed: 1260, games: { snake: { energy: 'calm' } } });
  expect(text()).toContain(fr.summary.own(1));
  await act(() => { type(fr.bed, '1200'); });
  await tick(fr.calmToo, true);
  expect(settings()).toMatchObject({ bed: 1200, calmToo: true });
  expect(text()).toContain(fr.summary.night(1140, 420));
  await act(() => { type(fr.bed, 'none'); });
  expect(settings().bed).toBeNull();
  expect(field(fr.preset.strict).checked).toBe(true);
});

it('adjusts every limit and each game on one page, then comes back without asking again', async () => {
  turnOn();
  await openParents();
  await push(fr.adjust);
  expect(one('h1').textContent).toBe(fr.page.title);
  expect(page.focused).toBe(one('h1'));
  await act(() => { type(fr.page.amount.goVery, '10'); });
  await act(() => { type(fr.page.amount.together, '45'); });
  await act(() => { type(fr.page.amount.lively, 'none'); });
  await act(() => { type(fr.page.amount.morning, '480'); });
  await act(() => { type('Jeu cards, Énergie', 'lively'); });
  await act(() => { type('Jeu chess, Par jour', '60'); });
  await act(() => { type('Jeu kart, Par jour', 'none'); });
  expect(settings()).toMatchObject({
    goVery: 10, together: 45, lively: null, morning: 480, games: { cards: { energy: 'lively' }, chess: { perDay: 60 }, kart: { perDay: null } },
  });
  // Back to what the game and its level give.
  await act(() => { type('Jeu cards, Énergie', 'calm'); });
  await act(() => { type('Jeu kart, Par jour', 'level'); });
  expect(settings().games).toEqual({ chess: { perDay: 60 } });
  expect(text()).toContain('Jeux sans vraie fin (Jeu kart)');

  await act(() => { click(all('button').find((button) => button.textContent === fr.page.back)!); });
  expect(one('h1').textContent).toBe(other.settings.title);
  expect(page.focused).toBe(one('button', fr.adjust));
  expect(text()).toContain(fr.custom);
});

it('shows the time of today for each game, and the last seven days', async () => {
  turnOn();
  played(chess, 12, at(12, 0, 20));
  played(kart, 25);
  played(snake, 0.5);
  await openParents();
  await push(fr.adjust);
  expect(all('li').map((line) => line.textContent).filter((line) => line.startsWith('Jeu ')).map((line) => /Aujourd’hui : (moins d’une minute|\d+ minutes?)/.exec(line)![1]))
    .toEqual(['0 minute', '0 minute', '25 minutes', 'moins d’une minute']);
  const rows = all('tr').slice(1).map((row) => row.textContent);
  expect(rows).toHaveLength(7);
  expect(rows[0]).toBe('mardi 22 décembre25 minutesJeu kart (25 minutes), Jeu snake (moins d’une minute)');
  expect(rows[1]).toBe('lundi 21 décembre0 minuteAucun jeu');
  expect(rows[2]).toBe('dimanche 20 décembre12 minutesJeu chess (12 minutes)');
});

it('erases the limits and the times with everything else', async () => {
  turnOn();
  played(kart, 5);
  await openParents();
  await push(other.settings.erase);
  expect(learning.state.value.limits.today.used).toEqual({});
  expect(field(fr.on).checked).toBe(false);
});

it('tells a child what is left, then that the round is the last one, before it starts', async () => {
  turnOn({ bed: null });
  await show(h(GamePage, { module: kart, games }));
  expect(text()).toContain(fr.left.break(20));
  await act(() => { played(kart, 18); });
  expect(text()).toContain('Dernière partie avant la pause.');
  expect(one('button', 'Jouer')).toBeDefined();
  await show(h(GamePage, { module: chess, games, key: 'chess' }));
  expect(all('p').some((line) => line.getAttribute('class') === 'minutes-left')).toBe(false);
});

it('says nothing during the round, even in the pause, then at its end that the break has come', async () => {
  turnOn({ goVery: 10, bed: null });
  await show(h(GamePage, { module: kart, games }));
  await act(() => { submit(); });
  await act(() => { for (let i = 0; i < 9 * 60; i++) shown.tick(1); });
  await act(() => shown.pause());
  for (const said of [...Object.values(fr.last), 'Il te reste', fr.closed.title.break]) expect(text()).not.toContain(said);
  await act(() => shown.resume());
  await round(3 * 60);
  expect(text()).toContain('Gagné');
  expect(text()).toContain(`${fr.closed.title.break}.`);

  await push('Rejouer');
  expect(one('h1').textContent).toBe(fr.closed.title.break);
  expect(page.focused).toBe(one('h1'));
  expect(text()).toContain('Jeu kart t’attend à partir de 12 h 13.');
  expect(text()).toContain(fr.closed.idea.break);
  // Calm games only, educational or not.
  expect(all('a').map((link) => link.getAttribute('href'))).toEqual(['#/', '#/jeu/cards', '#/jeu/chess']);
});

it('announces at the end of a round that the next one is the last', async () => {
  turnOn({ goVery: 10, bed: null });
  played(kart, 7);
  await show(h(GamePage, { module: kart, games }));
  await act(() => { submit(); });
  await round(60);
  expect(text()).toContain(fr.last.break);
});

it('opens the game again when the break is over, without a click', async () => {
  turnOn({ bed: null });
  played(kart, 20);
  await show(h(GamePage, { module: kart, games }));
  expect(one('h1').textContent).toBe(fr.closed.title.break);
  await act(() => { vi.advanceTimersByTime(10 * 60_000 + 30_000); });
  expect(one('button', 'Jouer')).toBeDefined();
});

it('opens the game when an adult gives minutes, even in the evening', async () => {
  vi.setSystemTime(at(20));
  turnOn();
  await show(h(GamePage, { module: kart, games }));
  expect(one('h1').textContent).toBe(fr.closed.title.evening);
  expect(text()).toContain('Jeu kart t’attend demain à partir de 7 h.');
  const [first, second, third] = one('p', 'Multipliez').textContent.match(/\d+/g)!.map(Number);
  const answer = first * second + (text().includes('puis ajoutez') ? third : -third);
  await act(() => { type(other.adult.answer, String(answer)); });
  await act(() => { submit(); });
  await push('10 minutes');
  expect(text()).toContain(fr.leftGift(10));
  expect(page.focused).toBe(one('button', 'Jouer'));
});

it('says after midnight that the game opens the same morning', async () => {
  vi.setSystemTime(at(0, 30));
  turnOn();
  await show(h(GamePage, { module: kart, games }));
  expect(text()).toContain('Jeu kart t’attend à partir de 7 h.');
});

it('proposes no game when the evening closes them all', async () => {
  vi.setSystemTime(at(20));
  turnOn({ calmToo: true });
  await show(h(GamePage, { module: chess, games }));
  expect(one('h1').textContent).toBe(fr.closed.night);
  expect(all('a').map((link) => link.getAttribute('href'))).toEqual(['#/']);
});

it('proposes only what the educational mode leaves open, and says that minutes will be needed', async () => {
  turnOn({ bed: null });
  learning.set({ on: true });
  played(kart, 20);
  await show(h(GamePage, { module: kart, games }));
  expect(one('h1').textContent).toBe(fr.closed.title.break);
  expect(text()).toContain(fr.closed.minutes(5));
  expect(all('a').map((link) => link.getAttribute('href'))).toEqual(['#/', '#/jeu/chess']);
});

it('says a simple word in a calm game after 30 minutes, and leaves it open', async () => {
  turnOn();
  played(chess, 29);
  await show(h(GamePage, { module: chess, games }));
  expect(text()).not.toContain(fr.long);
  await act(() => { submit(); });
  await round(90);
  expect(text()).toContain(fr.long);
  await push('Rejouer');
  expect(shown.state.value.phase).toBe('playing');
});

it('tells the catalogue about a break and the evening, and nothing otherwise', async () => {
  await show(h(QuietNow, {}));
  expect(text()).toBe('');
  await act(() => { turnOn(); });
  expect(text()).toBe('');
  await act(() => { played(snake, 30); });
  expect(text()).toBe('C’est la pause des jeux toniques, jusqu’à 12 h 10.');
  await act(() => { vi.advanceTimersByTime(10 * 60_000 + 30_000); });
  expect(text()).toBe('');
  vi.setSystemTime(at(19, 30));
  await act(() => { vi.advanceTimersByTime(30_000); });
  expect(text()).toBe(fr.now.evening(420));
  await act(() => { turnOn({ calmToo: true }); });
  expect(text()).toBe(fr.now.night(420));
});

it('says on the box of a closed game when it opens again, and nothing on an open one', async () => {
  const box = (id: string) => all('li').find((spot) => spot.textContent.includes(`Jeu ${id}`))!.textContent;
  const shelf = () => h(Shelf, { games });
  turnOn({ bed: null });
  await show(shelf());
  for (const { meta } of games) expect(box(meta.id)).not.toContain(fr.wait.closed);
  await act(() => { played(kart, 20); });
  expect(box('kart')).toContain(`${fr.wait.closed} Dès 12 h 10`);
  expect(box('snake')).toContain(`${fr.wait.closed} Dès 12 h 10`);
  expect(box('cards')).not.toContain(fr.wait.closed);
  // A screen reader says it on the link too, before the summary.
  const described = (id: string) => all('a').find((link) => link.textContent.includes(`Jeu ${id}`))!.getAttribute('aria-describedby')!.split(' ')
    .map((part) => all('span').find((element) => element.getAttribute('id') === part)!.textContent);
  expect(described('kart')).toEqual([`${fr.wait.closed} Dès 12 h 10`, expect.stringContaining('Un résumé.')]);
  expect(described('cards')).toEqual([expect.stringContaining('Un résumé.')]);
  // It opens by itself, without a click.
  await act(() => { vi.advanceTimersByTime(10 * 60_000 + 30_000); });
  expect(box('kart')).not.toContain(fr.wait.closed);

  await act(() => { played(kart, 10); });
  expect(box('kart')).toContain(`${fr.wait.closed} ${fr.wait.tomorrow}`);
  await act(() => { learning.erase(); learning.set({ on: true }); });
  expect(box('cards')).toContain(`${fr.wait.closed} ${fr.wait.minutes}`);
  expect(box('chess')).not.toContain(fr.wait.closed);
});

it('offers an open game first on the catalogue', async () => {
  vi.setSystemTime(at(20));
  turnOn();
  await show(h(Hero, { games: [kart, snake, chess] }));
  expect(one('header').textContent).toContain('Jeu chess');
});
