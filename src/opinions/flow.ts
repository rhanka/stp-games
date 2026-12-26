import type { Stars } from '../shell/ratings/store';
import type { MeResponse, Opinion, OpinionError, WithdrawResponse } from './client';
import { cleanOpinionText, type OpinionDraft } from './draft';

export const MIN_BIRTH_YEAR = 1900;
export const ADULT_AGE = 19;

const YEAR_RE = /^\d{4}$/;

/** Validates a `return_to` path per CONTRACT-1: no `%`, whitespace, `\`, `//`, `.` or `..` segments. */
export function safeReturnTo(path: string): string {
  if (!path.startsWith('/')) return '/';
  if (/[%\\\s]|\/\//.test(path)) return '/';
  const pathOnly = path.split(/[?#]/, 1)[0];
  if (pathOnly.split('/').some((part) => part === '.' || part === '..')) return '/';
  return path;
}

/** Builds `/auth/login?return_to=…` encoded exactly once. */
export function loginUrl(returnTo: string): string {
  return `/auth/login?return_to=${encodeURIComponent(safeReturnTo(returnTo))}`;
}

export type FlowStep =
  | 'idle'
  | 'checking_me'
  | 'silent'
  | 'not_allowed'
  | 'ask_year'
  | 'under_age'
  | 'sign_in'
  | 'redirecting'
  | 'declaring_age'
  | 'edit'
  | 'review'
  | 'sending'
  | 'checking_send'
  | 'sent'
  | 'withdrawing'
  | 'withdrawn'
  | 'real_check_required';

export interface FlowState {
  readonly step: FlowStep;
  readonly gameId: string;
  readonly returnTo: string;
  readonly version: string | undefined;
  readonly me: MeResponse | null;
  readonly deviceAdult: boolean;
  /** True for the current visit after a birth year under 19 was entered; never persisted. */
  readonly yearBlockedForVisit: boolean;
  readonly returning: boolean;
  readonly draft: OpinionDraft;
  readonly rawText: string;
  readonly opinion: Opinion | null;
  readonly yearError: 'invalid' | null;
  readonly starsMissing: boolean;
  readonly lastError: OpinionError | null;
  readonly notice: 'already_gone' | null;
  readonly sentSnapshot: { readonly stars: Stars; readonly text: string } | null;
}

export type FlowEffect =
  | { readonly type: 'fetch_me' }
  | { readonly type: 'post_age' }
  | { readonly type: 'set_adult'; readonly adult: boolean }
  | { readonly type: 'save_draft'; readonly gameId: string; readonly draft: OpinionDraft }
  | { readonly type: 'clear_draft'; readonly gameId: string }
  | { readonly type: 'set_returning'; readonly gameId: string | null }
  | { readonly type: 'navigate'; readonly url: string }
  | { readonly type: 'put_rating'; readonly gameId: string; readonly stars: Stars; readonly text: string | null; readonly version: string | undefined }
  | { readonly type: 'fetch_mine_all' }
  | { readonly type: 'delete_rating'; readonly gameId: string };

export type FlowEvent =
  | { readonly type: 'START'; readonly returning?: boolean | undefined; readonly seed?: OpinionDraft | undefined }
  | { readonly type: 'RETRY' }
  | { readonly type: 'ME_RESULT'; readonly result: { readonly ok: true; readonly value: MeResponse } | { readonly ok: false; readonly error: OpinionError } }
  | { readonly type: 'SUBMIT_YEAR'; readonly rawYear: string }
  | { readonly type: 'GO_SIGN_IN' }
  | { readonly type: 'AGE_RESULT'; readonly result: { readonly ok: true; readonly value: MeResponse } | { readonly ok: false; readonly error: OpinionError } }
  | { readonly type: 'EDIT_STARS'; readonly stars: Stars }
  | { readonly type: 'EDIT_TEXT'; readonly text: string }
  | { readonly type: 'PROCEED_REVIEW' }
  | { readonly type: 'BACK_TO_EDIT' }
  | { readonly type: 'CONFIRM_SEND' }
  | { readonly type: 'SEND_RESULT'; readonly result: { readonly ok: true; readonly value: Opinion } | { readonly ok: false; readonly error: OpinionError } }
  | { readonly type: 'MINE_ALL_RESULT'; readonly result: { readonly ok: true; readonly value: { readonly items: readonly Opinion[] } } | { readonly ok: false; readonly error: OpinionError } }
  | { readonly type: 'EDIT_EXISTING' }
  | { readonly type: 'WITHDRAW' }
  | { readonly type: 'WITHDRAW_RESULT'; readonly result: { readonly ok: true; readonly value: WithdrawResponse } | { readonly ok: false; readonly error: OpinionError } }
  | { readonly type: 'CLOSE' };

export interface FlowTransition {
  readonly state: FlowState;
  readonly effects: readonly FlowEffect[];
}

export interface InitialFlowOptions {
  readonly gameId: string;
  readonly returnTo: string;
  readonly version?: string | undefined;
  readonly deviceAdult: boolean;
  readonly draft?: OpinionDraft | undefined;
  readonly yearBlockedForVisit?: boolean | undefined;
}

export function initialFlowState(options: InitialFlowOptions): FlowState {
  const draft: OpinionDraft = options.draft ?? { stars: null, text: '' };
  return {
    step: 'idle',
    gameId: options.gameId,
    returnTo: safeReturnTo(options.returnTo),
    version: options.version,
    me: null,
    deviceAdult: options.deviceAdult,
    yearBlockedForVisit: options.yearBlockedForVisit ?? false,
    returning: false,
    draft,
    rawText: draft.text,
    opinion: null,
    yearError: null,
    starsMissing: false,
    lastError: null,
    notice: null,
    sentSnapshot: null,
  };
}

const stay = (state: FlowState, effects: readonly FlowEffect[] = []): FlowTransition => ({ state, effects });

function enterEditorOrReview(state: FlowState): FlowTransition {
  const nextStep: FlowStep = state.draft.stars !== null ? 'review' : 'edit';
  return stay({
    ...state,
    step: nextStep,
    returning: false,
    lastError: null,
    notice: null,
    starsMissing: false,
  });
}

function redirectToLogin(state: FlowState): FlowTransition {
  const cleanedDraft: OpinionDraft = { stars: state.draft.stars, text: cleanOpinionText(state.rawText) };
  return stay(
    {
      ...state,
      step: 'redirecting',
      draft: cleanedDraft,
      rawText: cleanedDraft.text,
      returning: false,
      lastError: null,
    },
    [
      { type: 'set_adult', adult: true },
      { type: 'save_draft', gameId: state.gameId, draft: cleanedDraft },
      { type: 'set_returning', gameId: state.gameId },
      { type: 'navigate', url: loginUrl(state.returnTo) },
    ],
  );
}

/**
 * Pure state machine implementing CONTRACT-1 without any DOM, storage or network access.
 * The birth year is evaluated in place and never stored in state or emitted in any effect.
 */
export function reduceFlow(state: FlowState, event: FlowEvent, nowYear: number): FlowTransition {
  switch (event.type) {
    case 'START': {
      if (state.yearBlockedForVisit) {
        return stay({ ...state, step: 'under_age', lastError: null, yearError: null });
      }
      const seededDraft = state.draft.stars === null && state.draft.text === '' && event.seed
        ? { stars: event.seed.stars, text: cleanOpinionText(event.seed.text) }
        : state.draft;
      return stay(
        {
          ...state,
          step: 'checking_me',
          draft: seededDraft,
          rawText: seededDraft.text,
          returning: event.returning ?? false,
          lastError: null,
          yearError: null,
          notice: null,
        },
        [{ type: 'fetch_me' }],
      );
    }

    case 'RETRY': {
      if (state.step === 'silent' || state.step === 'sign_in') {
        return stay(
          { ...state, step: 'checking_me', lastError: null, notice: null },
          [{ type: 'fetch_me' }],
        );
      }
      return stay(state);
    }

    case 'ME_RESULT': {
      if (state.step !== 'checking_me') return stay(state);
      const effects: FlowEffect[] = [];
      if (state.returning) effects.push({ type: 'set_returning', gameId: null });

      if (!event.result.ok) {
        if (event.result.error === 'unauthenticated') {
          if (state.returning) {
            // Returning from /auth/login still unauthenticated (cancelled or refused passkey): stop without looping.
            return stay(
              { ...state, step: 'sign_in', me: null, returning: false, lastError: null },
              effects,
            );
          }
          if (state.deviceAdult) {
            return redirectToLogin({ ...state, me: null });
          }
          return stay({ ...state, step: 'ask_year', me: null, returning: false, yearError: null, lastError: null }, effects);
        }
        return stay({ ...state, step: 'silent', returning: false, lastError: event.result.error }, effects);
      }

      const me = event.result.value;
      if (me.kind === 'adult') {
        effects.push({ type: 'set_adult', adult: true });
        return stay(
          { ...enterEditorOrReview({ ...state, me, deviceAdult: true }).state },
          effects,
        );
      }
      if (me.kind !== null) {
        return stay({ ...state, step: 'not_allowed', me, returning: false, lastError: null }, effects);
      }
      // Signed in, age === 'none'.
      if (state.deviceAdult) {
        return stay(
          { ...state, step: 'declaring_age', me, returning: false, lastError: null },
          [...effects, { type: 'post_age' }],
        );
      }
      return stay({ ...state, step: 'ask_year', me, returning: false, yearError: null, lastError: null }, effects);
    }

    case 'SUBMIT_YEAR': {
      if (state.step !== 'ask_year') return stay(state);
      const trimmed = event.rawYear.trim();
      const parsed = YEAR_RE.test(trimmed) ? Number(trimmed) : NaN;
      if (!Number.isInteger(parsed) || parsed < MIN_BIRTH_YEAR || parsed > nowYear) {
        return stay({ ...state, yearError: 'invalid' });
      }
      // Discarded immediately after this comparison: never saved, logged, sent or placed in any URL.
      const isAdult = nowYear - parsed >= ADULT_AGE;
      if (!isAdult) {
        return stay({
          ...state,
          step: 'under_age',
          yearBlockedForVisit: true,
          yearError: null,
          lastError: null,
        });
      }
      if (state.me !== null && state.me.kind === null && state.me.age === 'none') {
        return stay(
          { ...state, step: 'declaring_age', deviceAdult: true, yearError: null, lastError: null },
          [{ type: 'set_adult', adult: true }, { type: 'post_age' }],
        );
      }
      return redirectToLogin({ ...state, deviceAdult: true, yearError: null });
    }

    case 'GO_SIGN_IN': {
      if (state.step !== 'sign_in' || state.yearBlockedForVisit) return stay(state);
      if (!state.deviceAdult) {
        return stay({ ...state, step: 'ask_year', yearError: null, lastError: null });
      }
      return redirectToLogin(state);
    }

    case 'AGE_RESULT': {
      if (state.step !== 'declaring_age') return stay(state);
      if (!event.result.ok) {
        const err = event.result.error;
        if (err === 'unauthenticated') {
          return stay({ ...state, step: 'sign_in', me: null, lastError: err });
        }
        if (err === 'adult_required') {
          if (state.me?.age === 'declared') {
            return stay({ ...state, step: 'real_check_required', lastError: err });
          }
          return stay({ ...state, step: 'silent', lastError: err });
        }
        return stay({ ...state, step: 'silent', lastError: err });
      }
      const me = event.result.value;
      if (me.kind === 'adult') {
        return stay(
          enterEditorOrReview({ ...state, me, deviceAdult: true }).state,
          [{ type: 'set_adult', adult: true }],
        );
      }
      if (me.kind !== null) {
        return stay({ ...state, step: 'not_allowed', me, lastError: null });
      }
      return stay({ ...state, step: 'silent', me, lastError: 'no_answer' });
    }

    case 'EDIT_STARS': {
      if (state.step !== 'edit') return stay(state);
      const nextDraft: OpinionDraft = { stars: event.stars, text: cleanOpinionText(state.rawText) };
      return stay(
        { ...state, draft: nextDraft, starsMissing: false, lastError: null },
        [{ type: 'save_draft', gameId: state.gameId, draft: nextDraft }],
      );
    }

    case 'EDIT_TEXT': {
      if (state.step !== 'edit') return stay(state);
      const nextDraft: OpinionDraft = { stars: state.draft.stars, text: cleanOpinionText(event.text) };
      return stay(
        { ...state, rawText: event.text, draft: nextDraft, lastError: null },
        [{ type: 'save_draft', gameId: state.gameId, draft: nextDraft }],
      );
    }

    case 'PROCEED_REVIEW': {
      if (state.step !== 'edit') return stay(state);
      if (state.draft.stars === null) {
        return stay({ ...state, starsMissing: true });
      }
      const cleanedDraft: OpinionDraft = { stars: state.draft.stars, text: cleanOpinionText(state.rawText) };
      return stay(
        { ...state, step: 'review', draft: cleanedDraft, rawText: cleanedDraft.text, starsMissing: false, lastError: null },
        [{ type: 'save_draft', gameId: state.gameId, draft: cleanedDraft }],
      );
    }

    case 'BACK_TO_EDIT': {
      if (state.step !== 'review') return stay(state);
      return stay({ ...state, step: 'edit', rawText: state.draft.text, lastError: null });
    }

    case 'CONFIRM_SEND': {
      if (state.step !== 'review' || state.draft.stars === null) return stay(state);
      const trimmed = cleanOpinionText(state.draft.text);
      const draft: OpinionDraft = { stars: state.draft.stars, text: trimmed };
      return stay(
        {
          ...state,
          step: 'sending',
          draft,
          rawText: trimmed,
          lastError: null,
          sentSnapshot: { stars: state.draft.stars, text: trimmed },
        },
        [
          { type: 'save_draft', gameId: state.gameId, draft },
          {
            type: 'put_rating',
            gameId: state.gameId,
            stars: state.draft.stars,
            text: trimmed.length > 0 ? trimmed : null,
            version: state.version,
          },
        ],
      );
    }

    case 'SEND_RESULT': {
      if (state.step !== 'sending') return stay(state);
      if (event.result.ok) {
        return stay(
          {
            ...state,
            step: 'sent',
            opinion: event.result.value,
            sentSnapshot: null,
            lastError: null,
            notice: null,
          },
          [{ type: 'clear_draft', gameId: state.gameId }],
        );
      }
      const err = event.result.error;
      if (err === 'no_answer') {
        // Ask mine/all before saying anything about whether the send landed.
        return stay(
          { ...state, step: 'checking_send', lastError: null },
          [{ type: 'fetch_mine_all' }],
        );
      }
      if (err === 'unauthenticated') {
        return stay({ ...state, step: 'sign_in', me: null, sentSnapshot: null, lastError: err });
      }
      if (err === 'adult_required' && state.me?.age === 'declared') {
        return stay({ ...state, step: 'real_check_required', sentSnapshot: null, lastError: err });
      }
      // Draft always stays on the device; only a new user gesture sends again.
      return stay({ ...state, step: 'review', sentSnapshot: null, lastError: err });
    }

    case 'MINE_ALL_RESULT': {
      if (state.step !== 'checking_send') return stay(state);
      if (!event.result.ok) {
        if (event.result.error === 'unauthenticated') {
          return stay({ ...state, step: 'sign_in', me: null, sentSnapshot: null, lastError: 'unauthenticated' });
        }
        return stay({ ...state, step: 'silent', sentSnapshot: null, lastError: event.result.error });
      }
      const target = state.sentSnapshot;
      const found = event.result.value.items.find((item) => item.target.id === state.gameId);
      if (found && target && found.stars === target.stars && (found.text ?? '') === target.text) {
        return stay(
          {
            ...state,
            step: 'sent',
            opinion: found,
            sentSnapshot: null,
            lastError: null,
            notice: null,
          },
          [{ type: 'clear_draft', gameId: state.gameId }],
        );
      }
      return stay({ ...state, step: 'review', sentSnapshot: null, lastError: 'no_answer' });
    }

    case 'EDIT_EXISTING': {
      if (state.step !== 'sent' && state.step !== 'withdrawn') return stay(state);
      const nextDraft: OpinionDraft = state.opinion
        ? { stars: state.opinion.stars, text: state.opinion.text ?? '' }
        : { stars: null, text: '' };
      return stay(
        {
          ...state,
          step: 'edit',
          draft: nextDraft,
          rawText: nextDraft.text,
          lastError: null,
          notice: null,
          starsMissing: false,
        },
        [{ type: 'save_draft', gameId: state.gameId, draft: nextDraft }],
      );
    }

    case 'WITHDRAW': {
      if (state.step !== 'sent') return stay(state);
      return stay(
        { ...state, step: 'withdrawing', lastError: null, notice: null },
        [{ type: 'delete_rating', gameId: state.gameId }],
      );
    }

    case 'WITHDRAW_RESULT': {
      if (state.step !== 'withdrawing') return stay(state);
      if (event.result.ok) {
        return stay({
          ...state,
          step: 'withdrawn',
          opinion: null,
          draft: { stars: null, text: '' },
          rawText: '',
          lastError: null,
          notice: null,
        });
      }
      const err = event.result.error;
      if (err === 'not_found') {
        // Already gone on server: never claim "withdrawn" without a 200.
        return stay({
          ...state,
          step: 'idle',
          opinion: null,
          lastError: null,
          notice: 'already_gone',
        });
      }
      if (err === 'unauthenticated') {
        return stay({ ...state, step: 'sign_in', me: null, lastError: err });
      }
      if (err === 'adult_required' && state.me?.age === 'declared') {
        return stay({ ...state, step: 'real_check_required', lastError: err });
      }
      return stay({ ...state, step: 'sent', lastError: err });
    }

    case 'CLOSE': {
      if (state.step === 'sending' || state.step === 'checking_send' || state.step === 'withdrawing') {
        return stay(state);
      }
      return stay({ ...state, step: 'idle', lastError: null, yearError: null, starsMissing: false });
    }
  }
}
