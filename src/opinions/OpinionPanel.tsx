import './opinions.css';
import type { ComponentType } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { STARS, type Rating, type Stars } from '../shell/ratings/store';
import {
  createOpinionsClient,
  type Aggregate,
  type OpinionsClient,
  type PublicText,
} from './client';
import { MAX_OPINION_TEXT, opinionsDraft, type DraftStore } from './draft';
import {
  initialFlowState,
  loginUrl,
  nextFocusTarget,
  reduceFlow,
  type FlowEffect,
  type FlowEvent,
  type FlowState,
} from './flow';
import type { MyOpinionsProps } from './MyOpinions';
import { texts } from './texts';

type MyOpinionsModule = { readonly MyOpinions: ComponentType<MyOpinionsProps> };

export interface OpinionPanelProps {
  readonly gameId: string;
  readonly gameTitle: string;
  readonly localRating?: Rating | undefined;
  readonly version?: string | undefined;
  readonly returnTo?: string | undefined;
  readonly currentYear?: number | undefined;
  readonly client?: OpinionsClient | undefined;
  readonly draftStore?: DraftStore | undefined;
  readonly onNavigate?: ((url: string) => void) | undefined;
  readonly loadMyOpinions?: (() => Promise<MyOpinionsModule>) | undefined;
}

function OpinionStar({ on }: { on: boolean }) {
  return (
    <svg class={on ? 'star star-on' : 'star'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1L7.6 14 3 9.6l6.3-.8z" />
    </svg>
  );
}

function OpinionStarsShown({ stars }: { stars: Stars }) {
  return (
    <span class="stars-shown">
      <span class="visually-hidden">{texts.stars(stars)}</span>
      <span class="stars-row">{STARS.map((star) => <OpinionStar key={star} on={star <= stars} />)}</span>
    </span>
  );
}

function defaultReturnTo(): string {
  if (typeof window === 'undefined' || !window.location) return '/';
  const { pathname, search, hash } = window.location;
  return `${pathname || '/'}${search ?? ''}${hash ?? ''}`;
}

function defaultNavigate(url: string) {
  if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
    window.location.assign(url);
  }
}

const defaultClient = createOpinionsClient();
const defaultLoadMyOpinions = (): Promise<MyOpinionsModule> => import('./MyOpinions');

/**
 * Separate gesture under "Ma note" to send an opinion, plus public average and accepted comments when available.
 * Texts of other players are always rendered as plain text.
 */
export function OpinionPanel({
  gameId,
  gameTitle,
  localRating,
  version,
  returnTo,
  currentYear,
  client = defaultClient,
  draftStore = opinionsDraft,
  onNavigate = defaultNavigate,
  loadMyOpinions = defaultLoadMyOpinions,
}: OpinionPanelProps) {
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sendButtonRef = useRef<HTMLButtonElement>(null);
  const myOpinionsButtonRef = useRef<HTMLButtonElement>(null);
  const myTitleRef = useRef<HTMLHeadingElement>(null);
  const returningFromMyOpinionsRef = useRef(false);
  const aliveRef = useRef(true);
  const targetReturnTo = returnTo ?? defaultReturnTo();
  const nowYear = () => currentYear ?? new Date().getUTCFullYear();

  const [state, setState] = useState<FlowState>(() =>
    initialFlowState({
      gameId,
      returnTo: targetReturnTo,
      version,
      deviceAdult: draftStore.isAdult(),
      draft: draftStore.getDraft(gameId),
    }),
  );
  const stateRef = useRef<FlowState>(state);
  const [yearInput, setYearInput] = useState('');
  const [aggregate, setAggregate] = useState<Aggregate | null>(null);
  const [publicTexts, setPublicTexts] = useState<readonly PublicText[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [showMyOpinions, setShowMyOpinions] = useState(false);
  const [MyOpinionsComp, setMyOpinionsComp] = useState<ComponentType<MyOpinionsProps> | null>(null);
  const [myOpinionsLoadError, setMyOpinionsLoadError] = useState(false);
  const prevStepRef = useRef<FlowState['step']>(state.step);
  const isSignedIn = signedIn || state.me !== null;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const runEffects = (effects: readonly FlowEffect[]) => {
    for (const effect of effects) {
      switch (effect.type) {
        case 'set_adult':
          draftStore.setAdult(effect.adult);
          break;
        case 'save_draft':
          draftStore.setDraft(effect.gameId, effect.draft);
          break;
        case 'clear_draft':
          draftStore.clearDraft(effect.gameId);
          break;
        case 'set_returning':
          draftStore.setReturning(effect.gameId);
          break;
        case 'navigate':
          if (!effect.force && !draftStore.kept.peek()) {
            dispatch({ type: 'SIGN_IN_STORAGE_UNAVAILABLE' });
            break;
          }
          onNavigate(effect.url);
          break;
        case 'fetch_me':
          void client.getMe().then((result) => {
            if (aliveRef.current) dispatch({ type: 'ME_RESULT', result });
          });
          break;
        case 'post_age':
          void client.declareAdult().then((result) => {
            if (aliveRef.current) dispatch({ type: 'AGE_RESULT', result });
          });
          break;
        case 'put_rating':
          void client.putRating({
            id: effect.gameId,
            stars: effect.stars,
            text: effect.text,
            version: effect.version,
          }).then((result) => {
            if (aliveRef.current) dispatch({ type: 'SEND_RESULT', result });
          });
          break;
        case 'fetch_mine_all':
          void client.getMineAll().then((result) => {
            if (aliveRef.current) dispatch({ type: 'MINE_ALL_RESULT', result });
          });
          break;
        case 'delete_rating':
          void client.deleteRating(effect.gameId).then((result) => {
            if (aliveRef.current) dispatch({ type: 'WITHDRAW_RESULT', result });
          });
          break;
      }
    }
  };

  const dispatch = (event: FlowEvent) => {
    const transition = reduceFlow(stateRef.current, event, nowYear());
    stateRef.current = transition.state;
    setState(transition.state);
    if (event.type === 'ME_RESULT' && event.result.ok) {
      setSignedIn(true);
    } else if (
      (event.type === 'ME_RESULT'
        || event.type === 'AGE_RESULT'
        || event.type === 'SEND_RESULT'
        || event.type === 'MINE_ALL_RESULT'
        || event.type === 'WITHDRAW_RESULT')
      && !event.result.ok
      && event.result.error === 'unauthenticated'
    ) {
      setSignedIn(false);
    } else if (event.type === 'SESSION_ENDED') {
      setSignedIn(false);
    }
    if (event.type === 'SUBMIT_YEAR' && transition.state.step !== 'ask_year') {
      // Clear the birth year field immediately after evaluation.
      setYearInput('');
    }
    runEffects(transition.effects);
  };

  // Load public aggregates and texts for this game; silent failure keeps the game page usable.
  useEffect(() => {
    let active = true;
    void client.getAggregates().then((res) => {
      if (!active || !res.ok) return;
      const found = res.value.items.find((item) => item.target.id === gameId) ?? null;
      setAggregate(found);
    });
    void client.getTexts({ id: gameId, limit: 20 }).then((res) => {
      if (!active || !res.ok) return;
      setPublicTexts(res.value.items);
    });
    return () => {
      active = false;
    };
  }, [client, gameId]);

  // Resume automatically when returning from /auth/login for this game; otherwise check silently if signed in.
  useEffect(() => {
    if (draftStore.getReturning() === gameId) {
      dispatch({ type: 'START', returning: true });
      return;
    }
    let active = true;
    void client.getMe().then((res) => {
      if (!active || !res.ok) return;
      if (stateRef.current.me === null && stateRef.current.step === 'idle') {
        setSignedIn(true);
      }
    });
    return () => {
      active = false;
    };
  }, [client, draftStore, gameId]);

  // Move focus to the new step's heading, or back to "Envoyer mon avis" when returning to idle.
  useEffect(() => {
    const target = nextFocusTarget(prevStepRef.current, state.step);
    prevStepRef.current = state.step;
    if (showMyOpinions) return;
    if (target === 'send_button') sendButtonRef.current?.focus();
    else if (target === 'heading') headingRef.current?.focus();
  }, [state.step]);

  // Focus MyOpinions's title while loading on demand, and restore focus when returning.
  useEffect(() => {
    if (showMyOpinions) {
      if (!MyOpinionsComp) myTitleRef.current?.focus();
      return;
    }
    if (!returningFromMyOpinionsRef.current) return;
    returningFromMyOpinionsRef.current = false;
    if (isSignedIn && myOpinionsButtonRef.current) {
      myOpinionsButtonRef.current.focus();
    } else if (state.step === 'idle') {
      sendButtonRef.current?.focus();
    } else {
      headingRef.current?.focus();
    }
  }, [showMyOpinions, MyOpinionsComp]);

  const startGesture = () => {
    const seed = localRating ? { stars: localRating.stars, text: localRating.comment } : undefined;
    dispatch({ type: 'START', seed });
  };

  const openMyOpinions = () => {
    setMyOpinionsLoadError(false);
    setShowMyOpinions(true);
    if (!MyOpinionsComp) {
      void loadMyOpinions()
        .then((mod) => {
          if (aliveRef.current) setMyOpinionsComp(() => mod.MyOpinions);
        })
        .catch(() => {
          if (aliveRef.current) setMyOpinionsLoadError(true);
        });
    }
  };

  const closeMyOpinions = () => {
    returningFromMyOpinionsRef.current = true;
    setShowMyOpinions(false);
  };

  const handleSessionEnded = (reason: 'signed_out' | 'erased') => {
    setSignedIn(false);
    dispatch({ type: 'SESSION_ENDED', erased: reason === 'erased' });
  };

  const renderStep = () => {
    switch (state.step) {
      case 'idle':
        return (
          <>
            {state.notice === 'already_gone' && <p role="status">{texts.alreadyGone}</p>}
            <div class="op-actions">
              <button type="button" class="op-btn" ref={sendButtonRef} onClick={startGesture}>
                {texts.sendButton}
              </button>
              {isSignedIn && (
                <button type="button" class="op-btn" ref={myOpinionsButtonRef} onClick={openMyOpinions}>
                  {texts.allMyOpinions}
                </button>
              )}
            </div>
          </>
        );

      case 'checking_me':
      case 'declaring_age':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.sectionTitle}</h3>
            <p role="status">{texts.checking}</p>
          </>
        );

      case 'silent':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.silentTitle}</h3>
            <p class="op-error" role="alert">{texts.silentBody}</p>
            <div class="op-actions">
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'RETRY' })}>
                {texts.retry}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.close}
              </button>
            </div>
          </>
        );

      case 'not_allowed':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.notAllowedTitle}</h3>
            <p>{texts.notAllowedBody}</p>
          </>
        );

      case 'ask_year':
        return (
          <form
            class="op-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              dispatch({ type: 'SUBMIT_YEAR', rawYear: yearInput });
            }}
          >
            <h3 ref={headingRef} tabIndex={-1}>{texts.yearTitle}</h3>
            <div class="op-field">
              <label for={`${id}-year`}>{texts.yearLabel}</label>
              <input
                id={`${id}-year`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={yearInput}
                aria-invalid={state.yearError ? 'true' : undefined}
                aria-describedby={`${id}-year-note${state.yearError ? ` ${id}-year-err` : ''}`}
                onInput={(event) => setYearInput(event.currentTarget.value)}
              />
              <p class="op-note" id={`${id}-year-note`}>{texts.yearNotKept}</p>
              {state.yearError && (
                <p class="op-error" id={`${id}-year-err`} role="alert">
                  {texts.yearInvalid(nowYear())}
                </p>
              )}
            </div>
            <div class="op-actions">
              <button type="submit" class="op-btn op-btn-primary">{texts.yearSubmit}</button>
              <button type="button" class="op-btn" onClick={() => { setYearInput(''); dispatch({ type: 'CLOSE' }); }}>
                {texts.cancel}
              </button>
            </div>
          </form>
        );

      case 'under_age':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.underAgeTitle}</h3>
            <p>{texts.underAgeBody}</p>
          </>
        );

      case 'sign_in':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p>{texts.signInBody}</p>
            {state.lastError && <p class="op-error" role="alert">{texts.errorMessage(state.lastError)}</p>}
            <div class="op-actions">
              <button type="button" class="op-btn op-btn-primary" onClick={() => dispatch({ type: 'GO_SIGN_IN' })}>
                {texts.signIn}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.cancel}
              </button>
            </div>
          </>
        );

      case 'sign_in_unsaved':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p class="op-error" role="alert">{texts.storageRefusedSignIn}</p>
            {state.draft.text.length > 0 && (
              <p class="op-text" dir="auto">{state.draft.text}</p>
            )}
            <div class="op-actions">
              <button type="button" class="op-btn op-btn-primary" onClick={() => dispatch({ type: 'GO_SIGN_IN_ANYWAY' })}>
                {texts.signInAnyway}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.cancel}
              </button>
            </div>
          </>
        );

      case 'redirecting':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p role="status">{texts.redirecting}</p>
            <a class="op-link" href={loginUrl(state.returnTo)}>{texts.redirectingLink}</a>
          </>
        );

      case 'edit':
        return (
          <form
            class="op-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              dispatch({ type: 'PROCEED_REVIEW' });
            }}
          >
            <h3 ref={headingRef} tabIndex={-1}>{texts.editTitle(gameTitle)}</h3>
            <fieldset class="op-stars-group" aria-describedby={state.starsMissing ? `${id}-stars-err` : undefined}>
              <legend>{texts.starsLegend}</legend>
              <div class="op-stars-input">
                {STARS.map((star) => (
                  <label key={star}>
                    <input
                      type="radio"
                      name={`${id}-stars`}
                      value={star}
                      checked={state.draft.stars === star}
                      onChange={() => dispatch({ type: 'EDIT_STARS', stars: star })}
                    />
                    <OpinionStar on={state.draft.stars !== null && star <= state.draft.stars} />
                    <span class="visually-hidden">{texts.stars(star)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {state.starsMissing && (
              <p class="op-error" id={`${id}-stars-err`} role="alert">{texts.starsMissing}</p>
            )}
            <div class="op-field">
              <label for={`${id}-comment`}>{texts.commentLabel}</label>
              <p class="op-note" id={`${id}-personal`}>{texts.commentNoPersonal}</p>
              <textarea
                id={`${id}-comment`}
                rows={4}
                maxLength={MAX_OPINION_TEXT}
                aria-describedby={`${id}-personal ${id}-counter`}
                value={state.rawText}
                onInput={(event) => dispatch({ type: 'EDIT_TEXT', text: event.currentTarget.value })}
              />
              <p class="op-counter" id={`${id}-counter`}>{texts.counter(state.rawText.length, MAX_OPINION_TEXT)}</p>
              <p class="visually-hidden" role="status">{state.rawText.length >= MAX_OPINION_TEXT && texts.full(MAX_OPINION_TEXT)}</p>
            </div>
            <p class="op-public-notice">{texts.publicNotice}</p>
            {!draftStore.kept.value && <p class="op-note" role="status">{texts.draftNotKept}</p>}
            <div class="op-actions">
              <button type="submit" class="op-btn op-btn-primary">{texts.continue}</button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.cancel}
              </button>
            </div>
          </form>
        );

      case 'review':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            {state.draft.stars !== null && <p><OpinionStarsShown stars={state.draft.stars} /></p>}
            <p class="op-text" dir="auto">{state.draft.text.length > 0 ? state.draft.text : texts.reviewNoComment}</p>
            <p class="op-public-notice">{texts.publicNotice}</p>
            {state.lastError && <p class="op-error" role="alert">{texts.errorMessage(state.lastError)}</p>}
            {!draftStore.kept.value && <p class="op-note" role="status">{texts.draftNotKept}</p>}
            <div class="op-actions">
              <button type="button" class="op-btn op-btn-primary" onClick={() => dispatch({ type: 'CONFIRM_SEND' })}>
                {texts.confirmSend}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'BACK_TO_EDIT' })}>
                {texts.back}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.cancel}
              </button>
            </div>
          </>
        );

      case 'preparing_send':
      case 'sending':
      case 'checking_send':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            <p role="status">{texts.sending}</p>
          </>
        );

      case 'send_uncertain':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            <p class="op-error" role="alert">{texts.sendUncertain}</p>
            <p class="op-note">{texts.draftSavedLocal}</p>
            <div class="op-actions">
              <button type="button" class="op-btn op-btn-primary" onClick={() => dispatch({ type: 'CHECK_SEND_AGAIN' })}>
                {texts.checkAgain}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'BACK_TO_EDIT' })}>
                {texts.back}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.cancel}
              </button>
            </div>
          </>
        );

      case 'sent':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.sentTitle}</h3>
            {state.opinion && (
              <>
                <p><OpinionStarsShown stars={state.opinion.stars} /></p>
                {state.opinion.text !== null && state.opinion.textState !== null ? (
                  <>
                    <p class="op-text" dir="auto">{state.opinion.text}</p>
                    <p class="op-badge" role="status">{texts.textStateLabel(state.opinion.textState)}</p>
                  </>
                ) : (
                  <p role="status">{texts.noTextSent}</p>
                )}
              </>
            )}
            {state.lastError && <p class="op-error" role="alert">{texts.errorMessage(state.lastError)}</p>}
            <div class="op-actions">
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'EDIT_EXISTING' })}>
                {texts.editAgain}
              </button>
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'WITHDRAW' })}>
                {texts.withdraw}
              </button>
            </div>
          </>
        );

      case 'withdrawing':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.sentTitle}</h3>
            <p role="status">{texts.withdrawing}</p>
          </>
        );

      case 'withdrawn':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.withdrawnTitle}</h3>
            <p role="status">{texts.withdrawnBody(state.backupsUntil)}</p>
            <div class="op-actions">
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'EDIT_EXISTING' })}>
                {texts.sendButton}
              </button>
            </div>
          </>
        );

      case 'real_check_required':
        return (
          <>
            <h3 ref={headingRef} tabIndex={-1}>{texts.realCheckTitle}</h3>
            <p class="op-error" role="alert">{texts.realCheckBody}</p>
            <p class="op-note">{texts.draftSavedLocal}</p>
            <div class="op-actions">
              <button type="button" class="op-btn" onClick={() => dispatch({ type: 'CLOSE' })}>
                {texts.close}
              </button>
            </div>
          </>
        );
    }
  };

  if (showMyOpinions) {
    if (MyOpinionsComp) {
      return (
        <MyOpinionsComp
          returnTo={targetReturnTo}
          client={client}
          draftStore={draftStore}
          titleFor={(targetId) => (targetId === gameId ? gameTitle : targetId)}
          onNavigate={onNavigate}
          onBack={closeMyOpinions}
          onSessionEnded={handleSessionEnded}
        />
      );
    }
    return (
      <section class="my-opinions" aria-labelledby={`${id}-my-title`}>
        <h2 id={`${id}-my-title`} ref={myTitleRef} tabIndex={-1}>{texts.myTitle}</h2>
        <div class="op-actions">
          <button type="button" class="op-btn" onClick={closeMyOpinions}>
            {texts.backToPanel}
          </button>
        </div>
        {myOpinionsLoadError ? (
          <p class="op-error" role="alert">{texts.silentBody}</p>
        ) : (
          <p role="status">{texts.checking}</p>
        )}
      </section>
    );
  }

  const showMyButtonAfterStep = isSignedIn && (
    state.step === 'sent'
    || state.step === 'withdrawn'
    || state.step === 'not_allowed'
    || state.step === 'real_check_required'
  );

  return (
    <section class="opinions" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{texts.sectionTitle}</h2>
      {aggregate && (
        <p class="op-meta">
          {texts.average(aggregate.average.toFixed(2).replace('.', ','), aggregate.count)}
        </p>
      )}
      {renderStep()}
      {showMyButtonAfterStep && (
        <div class="op-actions">
          <button type="button" class="op-btn" ref={myOpinionsButtonRef} onClick={openMyOpinions}>
            {texts.allMyOpinions}
          </button>
        </div>
      )}
      {publicTexts.length > 0 && (
        <>
          <h3>{texts.playersTexts}</h3>
          <ul class="op-list">
            {publicTexts.map((item, index) => (
              <li class="op-card" key={`${item.updatedAt}-${index}`}>
                <OpinionStarsShown stars={item.stars} />
                <p class="op-text" dir="auto">{item.text}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
