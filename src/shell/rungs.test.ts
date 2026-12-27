// Level ladder progression: rule 5 win bar (no auto-advance), 0.4 s touch guard, region rollover, continuation and strength/size exclusions.
import { signal } from '@preact/signals';
import { type ComponentChild, h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameMeta, GameModule, Outcome } from '../core/contract';
import type { Session } from '../core/session';
import { firstUnwonRung, isLevelLadder, ladderRegionOption, nextBeyondRung, nextRung, nextUnwonRung, rungKey } from './rungs';
import { activate, all, installPage, one, page, submit, tap } from './testPage';

let shown: Session;
vi.mock('./GameCanvas', () => ({
  GameCanvas: ({ session, controls }: { session: Session; controls?: ComponentChild }) => {
    shown = session;
    return h('canvas', null, controls);
  },
}));
vi.mock('./loading/opening', async () => {
  const { signal } = await import('@preact/signals');
  const open = signal('open');
  return {
    openings: {
      part: () => open,
      askPart: () => Promise.resolve(),
      askPartAgain: () => Promise.resolve(),
    },
  };
});
installPage();
const { SETTLE_MS } = await import('./settle');
const { GamePage } = await import('./GamePage');
const { loadWinBar } = await import('./loadRest');
await loadWinBar();
const { saved } = await import('./saved');
const { learning } = await import('./learning/store');

const started: Record<string, string>[] = [];
let outcome = signal<Outcome | null>(null);
const regions = ['start', 'doubles'];
const ladderMeta = (id: string, extra: Partial<GameMeta> = {}, beyond = false): GameMeta => ({
  id, title: 'Échelle', summary: 'Résumé.', learning: 'Savoir.', rules: ['Règle.'], players: 1, view: { width: 1, height: 1 },
  parts: { option: 'region', only: ['doubles'] },
  options: [
    { id: 'region', label: 'Région', default: 'start', choices: regions.map((value, i) => ({ value, label: `R${i + 1}` })) },
    { id: 'niveau', label: 'Niveau', default: '1', rungs: true, ...(beyond && { beyond: true as const }),
      choices: Array.from({ length: 15 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) },
  ],
  ...extra,
});
const strengthMeta = (id: string): GameMeta => ({
  id, title: 'Échecs', summary: 'Résumé.', learning: 'Savoir.', rules: ['Règle.'], players: 1, view: { width: 1, height: 1 },
  parts: { option: 'mode', only: ['learn'] },
  options: [
    { id: 'mode', label: 'Mode', default: 'cpu', choices: [{ value: 'cpu', label: 'CPU' }, { value: 'duo', label: 'Duo' }, { value: 'learn', label: 'Learn' }] },
    { id: 'niveau', label: 'Échelon', default: '1', rungs: true, when: { option: 'mode', value: 'cpu' }, choices: ['1', '2'].map((v) => ({ value: v, label: v })) },
  ],
});
const sizeMeta = (id: string): GameMeta => ({
  id, title: 'Taquin', summary: 'Résumé.', learning: 'Savoir.', rules: ['Règle.'], players: 1, view: { width: 1, height: 1 },
  options: [
    { id: 'niveau', label: 'Taille', default: 'facile', rungs: true, choices: ['facile', 'moyen', 'difficile'].map((v) => ({ value: v, label: v })) },
  ],
});
const makeGame = (meta: GameMeta, wonRungs?: GameModule['wonRungs']): GameModule => ({
  meta,
  wonRungs,
  create(ctx) {
    started.push({ ...ctx.options });
    outcome = signal<Outcome | null>(null);
    return { status: signal('En jeu'), score: signal(null), outcome, update() {}, render() {}, dispose() {}, input() {} };
  },
});

const show = (what: ComponentChild) => act(() => {
  render(what, page.root as unknown as Element);
});
const wait = (ms: number) => act(() => {
  vi.advanceTimersByTime(ms);
});
const win = (result: Outcome = { result: 'won', message: 'Bravo.' }) => act(() => {
  outcome.value = result;
  shown.tick(1 / 16);
});
const checkedOf = (name: string) =>
  all('input').filter((input) => input.getAttribute('name') === name && input.checked).map((input) => input.value);
let count = 0;

afterEach(async () => {
  await show(null);
  learning.erase();
  vi.useRealTimers();
});

it('computes keys, next unwon rungs, region rollover, continuation and first unwon rung', () => {
  const meta = ladderMeta('calc', {}, true);
  expect(isLevelLadder(meta, { region: 'start', niveau: '1' })).toBe(true);
  expect(ladderRegionOption(meta, { region: 'start', niveau: '1' })?.id).toBe('region');
  expect(rungKey(meta, { region: 'start', niveau: '3' })).toBe('start/3');
  expect(nextRung(meta, { region: 'start', niveau: '15' })).toEqual({ region: 'doubles', niveau: '1' });
  expect(nextRung(meta, { region: 'doubles', niveau: '15' })).toEqual({ region: 'doubles', niveau: '16' });
  expect(nextRung(meta, { region: 'doubles', niveau: '16' })).toEqual({ region: 'doubles', niveau: '17' });
  expect(nextUnwonRung(meta, { region: 'start', niveau: '1' }, new Set(['start/1', 'start/2']))).toEqual({ region: 'start', niveau: '3' });
  expect(nextUnwonRung(meta, { region: 'start', niveau: '15' }, new Set(['start/15', 'doubles/1']))).toEqual({ region: 'doubles', niveau: '2' });
  expect(nextUnwonRung(meta, { region: 'doubles', niveau: '15' }, new Set(['doubles/15', 'doubles/16']))).toEqual({ region: 'doubles', niveau: '17' });
  const allFixed = new Set(regions.flatMap((r) => Array.from({ length: 15 }, (_, i) => `${r}/${i + 1}`)));
  expect(nextUnwonRung(ladderMeta('finite'), { region: 'doubles', niveau: '15' }, allFixed)).toBeNull();
  expect(nextBeyondRung(meta, { region: 'start', niveau: '1' }, new Set())).toBeNull();
  expect(nextBeyondRung(meta, { region: 'doubles', niveau: '1' }, new Set(['doubles/16']))).toBe(17);
  expect(firstUnwonRung(meta, { region: 'start', niveau: '1' }, new Set())).toBeNull();
  expect(firstUnwonRung(meta, { region: 'start', niveau: '1' }, new Set(['start/1', 'start/2']))).toEqual({ region: 'start', niveau: '3' });
  expect(firstUnwonRung(meta, { region: 'start', niveau: '1' }, allFixed)).toEqual({ region: 'doubles', niveau: '16' });

  // Mode-gated strength rungs (like echecs) and regionless size rungs (like doublons, taquin) are not level games.
  const chessLike = strengthMeta('chess-like');
  const taquinLike = sizeMeta('taquin-like');
  expect(isLevelLadder(chessLike, { mode: 'cpu', niveau: '1' })).toBe(false);
  expect(ladderRegionOption(chessLike, { mode: 'cpu', niveau: '1' })).toBeNull();
  expect(rungKey(chessLike, { mode: 'cpu', niveau: '1' })).toBe('1');
  expect(rungKey(chessLike, { mode: 'duo', niveau: '1' })).toBeNull();
  expect(nextRung(chessLike, { mode: 'cpu', niveau: '1' })).toEqual({ mode: 'cpu', niveau: '2' });
  expect(nextRung(chessLike, { mode: 'cpu', niveau: '2' })).toBeNull();
  expect(isLevelLadder(taquinLike, { niveau: 'facile' })).toBe(false);
});

it('shows the docked win bar without auto-advancing, guards touches for 0.4 s, and allows keyboard activation at once', async () => {
  vi.useFakeTimers();
  started.length = 0;
  const id = `rungs-${count++}`;
  await show(h(GamePage, { module: makeGame(ladderMeta(id)), games: [] }));
  await act(() => { submit(); });
  await win();

  const badge = all('div').find((div) => div.getAttribute('role') === 'status' && div.textContent.includes('Niveau 1 réussi'))!;
  expect(badge).toBeDefined();
  expect([badge.getAttribute('role'), badge.getAttribute('aria-live')]).toEqual(['status', 'polite']);
  expect(badge.getAttribute('class')).toContain('rung-celebrate');
  expect(page.focused).toBe(one('section', 'Niveau 1 réussi'));
  expect(all('button').map((button) => button.textContent.trim())).toEqual(['Niveau suivant', 'Rejouer', 'Niveaux']);
  expect(saved.of(id).rungs).toEqual(['start/1']);

  // No timer advances alone.
  await wait(SETTLE_MS - 50);
  await act(() => { tap(one('button', 'Niveau suivant')); });
  expect(started).toHaveLength(1);
  await wait(10_000);
  expect(started).toHaveLength(1);

  // Touching the badge skips the celebration.
  await act(() => { badge.dispatchEvent(new Event('pointerdown')); });
  expect(badge.getAttribute('class')).not.toContain('rung-celebrate');

  // After 0.4 s, touch triggers "Niveau suivant".
  await act(() => { tap(one('button', 'Niveau suivant')); });
  expect(started.map(({ niveau }) => niveau)).toEqual(['1', '2']);

  // Keyboard / screen reader (detail === 0) activates immediately without waiting 0.4 s.
  await win();
  await act(() => { activate(one('button', 'Niveau suivant')); });
  expect(started.map(({ niveau }) => niveau)).toEqual(['1', '2', '3']);
});

it('replays the current level and returns to the level choice with the next unwon level preselected', async () => {
  vi.useFakeTimers();
  started.length = 0;
  const id = `rungs-${count++}`;
  await show(h(GamePage, { module: makeGame(ladderMeta(id)), games: [] }));
  await act(() => { submit(); });
  await win();
  await wait(SETTLE_MS + 50);
  await act(() => { tap(one('button', 'Rejouer')); });
  expect(started.map(({ niveau }) => niveau)).toEqual(['1', '1']);

  await win();
  await wait(SETTLE_MS + 50);
  await act(() => { tap(one('button', 'Niveaux')); });
  expect(checkedOf('region')).toEqual(['start']);
  expect(checkedOf('niveau')).toEqual(['2']);
});

it('rolls over after level 15 with a one-line chapter end note and shows all-complete message when finite', async () => {
  vi.useFakeTimers();
  started.length = 0;
  const id = `rungs-${count++}`;
  const doneFirst = Array.from({ length: 14 }, (_, i) => `start/${i + 1}`);
  await show(h(GamePage, { module: makeGame(ladderMeta(id, {}, false), () => doneFirst), games: [] }));
  expect(checkedOf('region')).toEqual(['start']);
  expect(checkedOf('niveau')).toEqual(['15']);
  await act(() => { submit(); });
  await win();
  expect(one('p', 'Chapitre terminé : R1')).toBeDefined();
  await act(() => { activate(one('button', 'Niveau suivant')); });
  expect(started.map((s) => `${s.region}/${s.niveau}`)).toEqual(['start/15', 'doubles/1']);

  await show(null);
  const finiteId = `rungs-fin-${count++}`;
  const allButLast = regions.flatMap((r) => Array.from({ length: 15 }, (_, i) => `${r}/${i + 1}`)).slice(0, -1);
  await show(h(GamePage, { module: makeGame(ladderMeta(finiteId, {}, false), () => allButLast), games: [] }));
  await act(() => { submit(); });
  await win();
  expect(one('p', 'Tous les niveaux sont réussis')).toBeDefined();
  expect(all('button').map((button) => button.textContent.trim())).toEqual(['Rejouer', 'Niveaux']);
});

it('replaces Niveau suivant with end of session when parental time limits are reached, keeping the win saved', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-26T22:00:00'));
  started.length = 0;
  const id = `rungs-limit-${count++}`;
  await show(h(GamePage, { module: makeGame(ladderMeta(id)), games: [] }));
  await act(() => { submit(); });
  await act(() => {
    learning.limit((limits) => ({
      ...limits,
      settings: { ...limits.settings, on: true, calmToo: true, bed: 20 * 60, morning: 7 * 60 },
    }));
  });
  await win();
  expect(saved.of(id).rungs).toEqual(['start/1']);
  expect(all('button').map((button) => button.textContent.trim())).toEqual(['Terminer']);
  await act(() => { activate(one('button', 'Terminer')); });
  expect(one('h1', 'Les jeux se reposent pour la nuit')).toBeDefined();
});

it('preselects the first unwon rung from saved progress and shows Suite on the last region', async () => {
  vi.useFakeTimers();
  started.length = 0;
  const id = `rungs-${count++}`;
  const done = Array.from({ length: 15 }, (_, i) => `start/${i + 1}`);
  await show(h(GamePage, { module: makeGame(ladderMeta(id, {}, true), () => done), games: [] }));
  expect(checkedOf('region')).toEqual(['doubles']);
  expect(checkedOf('niveau')).toEqual(['1']);
  expect(one('label', 'Suite (16)')).toBeDefined();
});

it('keeps today’s end panel for strength rungs, size rungs, and lost rounds', async () => {
  vi.useFakeTimers();
  for (const meta of [strengthMeta(`chess-${count++}`), sizeMeta(`taquin-${count++}`)]) {
    await show(h(GamePage, { module: makeGame(meta), games: [] }));
    await act(() => { submit(); });
    await win();
    expect(one('section', 'Gagné !')).toBeDefined();
    expect(all('button').some((button) => button.textContent.includes('Niveau suivant'))).toBe(false);
    expect(saved.of(meta.id).rungs).toBeUndefined();
    await show(null);
  }

  const id = `rungs-lost-${count++}`;
  await show(h(GamePage, { module: makeGame(ladderMeta(id)), games: [] }));
  await act(() => { submit(); });
  await win({ result: 'lost', message: 'Perdu.' });
  await wait(5000);
  expect(one('section', 'Pas cette fois')).toBeDefined();
});
