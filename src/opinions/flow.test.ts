import { describe, expect, it } from 'vitest';
import type { Opinion } from './client';
import {
  initialFlowState,
  loginUrl,
  reduceFlow,
  safeReturnTo,
  type FlowEffect,
  type FlowEvent,
  type FlowState,
} from './flow';

const YEAR = 2026;

const sampleOpinion = (stars: 1 | 2 | 3 | 4 | 5 = 4, text: string | null = 'Bien'): Opinion => ({
  reference: '6d16492e-b210-47b2-adda-770c5a3c0825',
  target: { app: 'games', kind: 'game', id: 'example' },
  stars,
  text,
  textState: text === null ? null : 'received',
  version: '0.2.138',
  updatedAt: '2026-12-31T18:05:00.000Z',
});

function run(start: FlowState, events: readonly FlowEvent[]) {
  let state = start;
  const allEffects: FlowEffect[] = [];
  for (const event of events) {
    const next = reduceFlow(state, event, YEAR);
    state = next.state;
    allEffects.push(...next.effects);
  }
  return { state, effects: allEffects };
}

describe('safeReturnTo and loginUrl', () => {
  it('accepts safe relative paths encoded once and falls back to / otherwise', () => {
    expect(safeReturnTo('/jeu/serpent')).toBe('/jeu/serpent');
    expect(loginUrl('/jeu/serpent')).toBe('/auth/login?return_to=%2Fjeu%2Fserpent');
    expect(loginUrl('/#/game/serpent')).toBe('/auth/login?return_to=%2F%23%2Fgame%2Fserpent');
    for (const bad of ['https://evil.example', '//evil.example', '/a%20b', '/a b', '/a\\b', '/a/./b', '/a/../b', 'relative']) {
      expect(safeReturnTo(bad)).toBe('/');
      expect(loginUrl(bad)).toBe('/auth/login?return_to=%2F');
    }
  });
});

describe('opinions flow state machine', () => {
  it('rejects years under 1900 or in the future, blocks under 19 neutrally for the visit, and never leaks the birth year', () => {
    const start = initialFlowState({ gameId: 'example', returnTo: '/games/example', deviceAdult: false });
    const asked = run(start, [
      { type: 'START' },
      { type: 'ME_RESULT', result: { ok: false, error: 'unauthenticated' } },
    ]);
    expect(asked.state.step).toBe('ask_year');

    const badYear = reduceFlow(asked.state, { type: 'SUBMIT_YEAR', rawYear: '1899' }, YEAR);
    expect(badYear.state.step).toBe('ask_year');
    expect(badYear.state.yearError).toBe('invalid');

    const futureYear = reduceFlow(asked.state, { type: 'SUBMIT_YEAR', rawYear: '2027' }, YEAR);
    expect(futureYear.state.step).toBe('ask_year');
    expect(futureYear.state.yearError).toBe('invalid');

    const under19 = reduceFlow(asked.state, { type: 'SUBMIT_YEAR', rawYear: String(YEAR - 18) }, YEAR);
    expect(under19.state.step).toBe('under_age');
    expect(under19.state.yearBlockedForVisit).toBe(true);
    expect(under19.effects).toEqual([]);
    expect(JSON.stringify(under19.state)).not.toContain(String(YEAR - 18));

    // Not offered again during the visit.
    const again = reduceFlow({ ...under19.state, step: 'idle' }, { type: 'START' }, YEAR);
    expect(again.state.step).toBe('under_age');
    expect(again.effects).toEqual([]);
  });

  it('keeps draft and adult flag, navigates to /auth/login, handles return and calls me/age when none', () => {
    const start = initialFlowState({
      gameId: 'example',
      returnTo: '/games/example',
      deviceAdult: false,
      draft: { stars: 4, text: 'Super jeu' },
    });
    const toLogin = run(start, [
      { type: 'START' },
      { type: 'ME_RESULT', result: { ok: false, error: 'unauthenticated' } },
      { type: 'SUBMIT_YEAR', rawYear: String(YEAR - 19) },
    ]);
    expect(toLogin.state.step).toBe('redirecting');
    expect(JSON.stringify(toLogin)).not.toContain(String(YEAR - 19));
    expect(toLogin.effects).toEqual([
      { type: 'fetch_me' },
      { type: 'set_adult', adult: true },
      { type: 'save_draft', gameId: 'example', draft: { stars: 4, text: 'Super jeu' } },
      { type: 'set_returning', gameId: 'example' },
      { type: 'navigate', url: '/auth/login?return_to=%2Fgames%2Fexample' },
    ]);

    // Back from Google login: me says none -> declare adult -> review draft before sending.
    const returned = run(
      initialFlowState({ gameId: 'example', returnTo: '/games/example', deviceAdult: true, draft: { stars: 4, text: 'Super jeu' } }),
      [
        { type: 'START', returning: true },
        { type: 'ME_RESULT', result: { ok: true, value: { kind: null, age: 'none' } } },
      ],
    );
    expect(returned.state.step).toBe('declaring_age');
    expect(returned.effects).toContainEqual({ type: 'set_returning', gameId: null });
    expect(returned.effects).toContainEqual({ type: 'post_age' });

    const declared = reduceFlow(returned.state, { type: 'AGE_RESULT', result: { ok: true, value: { kind: 'adult', age: 'declared' } } }, YEAR);
    expect(declared.state.step).toBe('review');
    expect(declared.state.draft).toEqual({ stars: 4, text: 'Super jeu' });
  });

  it('does not loop back to /auth/login when returning still unauthenticated', () => {
    const start = initialFlowState({ gameId: 'example', returnTo: '/games/example', deviceAdult: true });
    const res = run(start, [
      { type: 'START', returning: true },
      { type: 'ME_RESULT', result: { ok: false, error: 'unauthenticated' } },
    ]);
    expect(res.state.step).toBe('sign_in');
    expect(res.effects).toEqual([{ type: 'fetch_me' }, { type: 'set_returning', gameId: null }]);
  });

  it('shows no opinion form for any kind other than null or adult', () => {
    const start = initialFlowState({ gameId: 'example', returnTo: '/', deviceAdult: true });
    const res = run(start, [
      { type: 'START' },
      { type: 'ME_RESULT', result: { ok: true, value: { kind: 'other', age: 'verified' } } },
    ]);
    expect(res.state.step).toBe('not_allowed');
  });

  it('checks mine/all before saying anything when a send gets no_answer', () => {
    const base = initialFlowState({
      gameId: 'example',
      returnTo: '/',
      deviceAdult: true,
      draft: { stars: 4, text: 'Bien' },
    });
    const checking = run(base, [
      { type: 'START' },
      { type: 'ME_RESULT', result: { ok: true, value: { kind: 'adult', age: 'declared' } } },
      { type: 'CONFIRM_SEND' },
      { type: 'SEND_RESULT', result: { ok: false, error: 'no_answer' } },
    ]);
    expect(checking.state.step).toBe('checking_send');
    expect(checking.state.lastError).toBeNull();
    expect(checking.effects).toContainEqual({ type: 'fetch_mine_all' });

    // Case 1: opinion actually landed on server.
    const landed = reduceFlow(
      checking.state,
      { type: 'MINE_ALL_RESULT', result: { ok: true, value: { items: [sampleOpinion(4, 'Bien')] } } },
      YEAR,
    );
    expect(landed.state.step).toBe('sent');
    expect(landed.effects).toEqual([{ type: 'clear_draft', gameId: 'example' }]);

    // Case 2: opinion is not on server -> draft stays, no automatic resend.
    const missing = reduceFlow(
      checking.state,
      { type: 'MINE_ALL_RESULT', result: { ok: true, value: { items: [] } } },
      YEAR,
    );
    expect(missing.state.step).toBe('review');
    expect(missing.state.lastError).toBe('no_answer');
    expect(missing.state.draft).toEqual({ stars: 4, text: 'Bien' });
    expect(missing.effects).toEqual([]);
  });

  it('keeps the draft after any failure and moves to real_check_required on adult_required while declared', () => {
    const base = initialFlowState({
      gameId: 'example',
      returnTo: '/',
      deviceAdult: true,
      draft: { stars: 5, text: 'Génial' },
    });
    const ready = run(base, [
      { type: 'START' },
      { type: 'ME_RESULT', result: { ok: true, value: { kind: 'adult', age: 'declared' } } },
    ]).state;

    for (const error of ['denied', 'rate_limited', 'internal', 'invalid_text'] as const) {
      const failed = run(ready, [
        { type: 'CONFIRM_SEND' },
        { type: 'SEND_RESULT', result: { ok: false, error } },
      ]);
      expect(failed.state.step).toBe('review');
      expect(failed.state.lastError).toBe(error);
      expect(failed.state.draft).toEqual({ stars: 5, text: 'Génial' });
    }

    const realCheck = run(ready, [
      { type: 'CONFIRM_SEND' },
      { type: 'SEND_RESULT', result: { ok: false, error: 'adult_required' } },
    ]);
    expect(realCheck.state.step).toBe('real_check_required');
    expect(realCheck.state.draft).toEqual({ stars: 5, text: 'Génial' });
  });

  it('distinguishes withdraw 200 from 404 already_gone', () => {
    const sentState: FlowState = {
      ...initialFlowState({ gameId: 'example', returnTo: '/', deviceAdult: true }),
      step: 'sent',
      opinion: sampleOpinion(4, 'Bien'),
    };
    const ok200 = run(sentState, [
      { type: 'WITHDRAW' },
      { type: 'WITHDRAW_RESULT', result: { ok: true, value: { withdrawn: true, backupsUntil: null } } },
    ]);
    expect(ok200.state.step).toBe('withdrawn');

    const gone404 = run(sentState, [
      { type: 'WITHDRAW' },
      { type: 'WITHDRAW_RESULT', result: { ok: false, error: 'not_found' } },
    ]);
    expect(gone404.state.step).toBe('idle');
    expect(gone404.state.notice).toBe('already_gone');
  });
});
