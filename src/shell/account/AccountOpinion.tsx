import './account.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Button } from '../components';
import { useHold } from '../hold';
import { StarsInput, StarsShown } from '../ratings/Stars';
import type { Rating, Stars } from '../ratings/store';
import {
  createAccountClient,
  type AccountClient,
  type AggregateItem,
  type ApiFailure,
  type MeInfo,
  type Opinion,
  type PublicTextItem,
} from './client';
import { MyDataPanel } from './MyDataPanel';
import { NotOldEnough } from './NotOldEnough';
import {
  accountStore,
  buildLoginUrl,
  cleanOpinionText,
  evaluateBirthYear,
  listenSessionEnd,
  MAX_OPINION_TEXT,
  publishIfUnauthenticated,
  sanitizeVersion,
  type AccountStore,
} from './storage';
import { texts, type ErrorCode } from './texts';

export interface AccountOpinionProps {
  readonly gameId: string;
  readonly gameTitle: string;
  readonly localRating?: Rating;
  readonly version?: string;
  readonly currentYear?: number;
  readonly client?: AccountClient;
  readonly store?: AccountStore;
  readonly onNavigate?: (url: string) => void;
}

type Step =
  | 'idle'
  | 'ask_year'
  | 'not_old_enough'
  | 'sign_in'
  | 'sign_in_unsaved'
  | 'redirecting'
  | 'declaring_age'
  | 'not_allowed'
  | 'edit'
  | 'review'
  | 'sending'
  | 'uncertain'
  | 'sent'
  | 'withdrawing'
  | 'withdrawn';

const defaultClient = createAccountClient();

function defaultVersion(): string | undefined {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return undefined;
  return sanitizeVersion(document.querySelector('meta[name="version"]')?.getAttribute('content'));
}

function defaultReturnTo(): string {
  if (typeof window === 'undefined' || !window.location) return '/';
  const pathname = window.location.pathname || '/';
  const search = window.location.search || '';
  const hash = window.location.hash || '';
  return `${pathname}${search}${hash}`;
}

function defaultNavigate(url: string) {
  if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
    window.location.assign(url);
  }
}

function mapFailureCode(failure: ApiFailure, me: MeInfo | null): ErrorCode {
  if (failure.code === 'adult_required' && me?.age === 'declared') return 'adult_verification_required';
  return failure.code;
}

function textStateLabel(state: string): string {
  if (state === 'received') return texts.textStateReceived;
  if (state === 'approved') return texts.textStateApproved;
  if (state === 'refused') return texts.textStateRefused;
  return texts.textStateUnknown;
}

function formatAverage(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

function sameDraftAndOpinion(stars: Stars, text: string, opinion: Opinion): boolean {
  const normalizedDraft = cleanOpinionText(text);
  const normalizedOpinion = opinion.text ?? '';
  return opinion.stars === stars && normalizedOpinion === normalizedDraft;
}

/**
 * Shown under "Ma note" on a game page ONLY after GET /api/games/v1/me answers 200 or 401 with JSON.
 * Never asked at start-up.
 */
export function AccountOpinion({
  gameId,
  gameTitle,
  localRating,
  version,
  currentYear,
  client = defaultClient,
  store = accountStore,
  onNavigate = defaultNavigate,
}: AccountOpinionProps) {
  const id = useId();
  const aliveRef = useRef(true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sendBtnRef = useRef<HTMLButtonElement>(null);
  const prevStepRef = useRef<Step>('idle');
  const resolvedVersion = sanitizeVersion(version) ?? defaultVersion();
  const yearNow = () => currentYear ?? new Date().getUTCFullYear();

  const [available, setAvailable] = useState(false);
  const [me, setMe] = useState<MeInfo | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [showMyData, setShowMyData] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);

  const [yearInput, setYearInput] = useState('');
  const [yearError, setYearError] = useState(false);

  const [stars, setStars] = useState<Stars | undefined>(undefined);
  const [rawText, setRawText] = useState('');
  const [starsMissing, setStarsMissing] = useState(false);

  const [opinion, setOpinion] = useState<Opinion | null>(null);
  const [unconfirmedMatch, setUnconfirmedMatch] = useState(false);
  const [backupsUntil, setBackupsUntil] = useState<string | null>(null);
  const draftFromOpinionRef = useRef(false);
  const [draftPersisted, setDraftPersisted] = useState(false);

  const sessionGenRef = useRef(0);
  const sessionSourceRef = useRef<object>({});
  const stepRef = useRef<Step>('idle');
  const showMyDataRef = useRef(false);
  stepRef.current = step;
  showMyDataRef.current = showMyData;

  const [aggregate, setAggregate] = useState<AggregateItem | null>(null);
  const [publicTexts, setPublicTexts] = useState<readonly PublicTextItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [textsError, setTextsError] = useState<ErrorCode | null>(null);

  useHold(step === 'edit' || step === 'review' || step === 'ask_year' || step === 'sign_in');

  const invalidateSession = (options: {
    clearDraftState: boolean;
    statusNotice: string | null;
    errorCode: ErrorCode | null;
    nextStep: Step;
  }) => {
    sessionGenRef.current += 1;
    stepRef.current = options.nextStep;
    showMyDataRef.current = false;
    setMe(null);
    setOpinion(null);
    setUnconfirmedMatch(false);
    setBackupsUntil(null);
    setShowMyData(false);
    setYearInput('');
    setYearError(false);
    setStarsMissing(false);
    if (options.clearDraftState) {
      draftFromOpinionRef.current = false;
      setDraftPersisted(false);
      setStars(undefined);
      setRawText('');
    }
    setErrorCode(options.errorCode);
    setStatusNotice(options.statusNotice);
    setStep(options.nextStep);
  };

  const handleUnauthenticated = (promptSignIn: boolean) => {
    const showSignIn = promptSignIn || stepRef.current !== 'idle' || showMyDataRef.current;
    invalidateSession({
      clearDraftState: draftFromOpinionRef.current,
      statusNotice: null,
      errorCode: showSignIn ? 'unauthenticated' : null,
      nextStep: showSignIn ? 'sign_in' : 'idle',
    });
  };

  const persistDraft = (nextStars: Stars | null, nextText: string) => {
    if (draftFromOpinionRef.current) {
      setDraftPersisted(false);
      return;
    }
    store.setDraft(gameId, { stars: nextStars, text: nextText, version: resolvedVersion });
    setDraftPersisted(store.kept.peek());
  };

  const seedDraftFrom = (nextStars: Stars | null, nextText: string, sessionOnly = false) => {
    const clean = cleanOpinionText(nextText);
    draftFromOpinionRef.current = sessionOnly;
    setStars(nextStars ?? undefined);
    setRawText(clean);
    if (!sessionOnly) {
      store.setDraft(gameId, { stars: nextStars, text: clean, version: resolvedVersion });
      setDraftPersisted(store.kept.peek());
    } else {
      setDraftPersisted(false);
    }
  };

  const loadPublic = () => {
    void client.getAggregates().then((result) => {
      if (!aliveRef.current || !result.ok) return;
      setAggregate(result.value.find((item) => item.target.id === gameId) ?? null);
    });
    void client.getTexts(gameId, null, 20).then((result) => {
      if (!aliveRef.current) return;
      if (!result.ok) {
        setTextsError(result.code);
        return;
      }
      setTextsError(null);
      setPublicTexts(result.value.items);
      setNextCursor(result.value.nextCursor);
    });
  };

  const loadExistingOpinion = () => {
    const gen = sessionGenRef.current;
    const reqSession = store.getSession();
    void client.getMineAll().then((result) => {
      publishIfUnauthenticated(result, store, reqSession, sessionSourceRef.current);
      if (!aliveRef.current || gen !== sessionGenRef.current) return;
      if (!result.ok) {
        if (result.code === 'unauthenticated') handleUnauthenticated(false);
        return;
      }
      const found = result.value.find((item) => item.target.id === gameId) ?? null;
      if (found) setOpinion(found);
    });
  };

  const proceedAsSignedIn = (account: MeInfo, resuming: boolean) => {
    if (account.kind !== null && account.kind !== 'adult') {
      setStep('not_allowed');
      return;
    }
    if (account.age === 'none') {
      if (!store.isAdult()) {
        setStep('ask_year');
        return;
      }
      setStep('declaring_age');
      const gen = sessionGenRef.current;
      const reqSession = store.getSession();
      void client.declareAdult().then((result) => {
        publishIfUnauthenticated(result, store, reqSession, sessionSourceRef.current);
        if (!aliveRef.current || gen !== sessionGenRef.current) return;
        if (result.ok) {
          setMe(result.value);
          if (result.value.kind !== null && result.value.kind !== 'adult') {
            setStep('not_allowed');
            return;
          }
          const savedDraft = store.getDraft(gameId);
          if (resuming && savedDraft?.stars) {
            setStars(savedDraft.stars);
            setRawText(savedDraft.text);
            setDraftPersisted(store.kept.peek());
            setStep('review');
          } else {
            setStep('edit');
          }
        } else if (result.code === 'unauthenticated') {
          handleUnauthenticated(true);
        } else {
          setErrorCode(mapFailureCode(result, account));
          setStep(resuming ? 'review' : 'idle');
        }
      });
      return;
    }
    const savedDraft = store.getDraft(gameId);
    if (resuming && savedDraft?.stars) {
      setStars(savedDraft.stars);
      setRawText(savedDraft.text);
      setDraftPersisted(store.kept.peek());
      setStep('review');
    } else if (resuming) {
      setStep('edit');
    }
  };

  // Probe service ONLY when opening a game page. Never at start-up.
  useEffect(() => {
    aliveRef.current = true;
    draftFromOpinionRef.current = false;
    setDraftPersisted(false);
    const gen = sessionGenRef.current;
    const stopSessionEnd = listenSessionEnd(store, () => {
      invalidateSession({
        clearDraftState: true,
        statusNotice: texts.signedOut,
        errorCode: null,
        nextStep: 'idle',
      });
    }, sessionSourceRef.current);
    void client.probeMe().then((probe) => {
      if (!aliveRef.current || !probe.available) return;
      setAvailable(true);
      loadPublic();
      if (gen !== sessionGenRef.current) return;
      if (!probe.signedIn) {
        invalidateSession({
          clearDraftState: draftFromOpinionRef.current,
          statusNotice: null,
          errorCode: null,
          nextStep: stepRef.current,
        });
        return;
      }
      setMe(probe.me);
      if (probe.me.kind === 'adult' || probe.me.age === 'none') {
        loadExistingOpinion();
      }
      if (store.getPendingGame() === gameId) {
        store.setPendingGame(null);
        const savedDraft = store.getDraft(gameId);
        if (savedDraft) {
          setStars(savedDraft.stars ?? undefined);
          setRawText(savedDraft.text);
          setDraftPersisted(store.kept.peek());
        }
        proceedAsSignedIn(probe.me, true);
      }
    });
    return () => {
      aliveRef.current = false;
      sessionGenRef.current += 1;
      stopSessionEnd();
    };
  }, [client, store, gameId]);

  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    if (showMyData || prev === step) return;
    if (step === 'idle') sendBtnRef.current?.focus();
    else headingRef.current?.focus();
  }, [step, showMyData]);

  if (!available) return null;

  if (showMyData && me) {
    return (
      <MyDataPanel
        client={client}
        store={store}
        gameId={gameId}
        age={me.age}
        titleFor={(targetId) => (targetId === gameId ? gameTitle : targetId)}
        onBack={() => {
          setShowMyData(false);
          sendBtnRef.current?.focus();
        }}
        getSessionGen={() => sessionGenRef.current}
        sessionSource={sessionSourceRef.current}
        onUnauthenticated={() => handleUnauthenticated(true)}
        onErased={(until) => {
          if (!aliveRef.current) return;
          invalidateSession({
            clearDraftState: true,
            statusNotice: texts.erasedBody(until),
            errorCode: null,
            nextStep: 'idle',
          });
          loadPublic();
        }}
        onSignedOut={(already) => {
          if (!aliveRef.current) return;
          invalidateSession({
            clearDraftState: true,
            statusNotice: already ? texts.alreadySignedOut : texts.signedOut,
            errorCode: null,
            nextStep: 'idle',
          });
        }}
      />
    );
  }

  const startSend = () => {
    setErrorCode(null);
    setStatusNotice(null);
    setUnconfirmedMatch(false);
    const savedDraft = store.getDraft(gameId);
    if (savedDraft) {
      draftFromOpinionRef.current = false;
      setStars(savedDraft.stars ?? localRating?.stars ?? undefined);
      setRawText(savedDraft.text || localRating?.comment || '');
      const usedLocalFallback =
        (savedDraft.stars === null && localRating?.stars !== undefined)
        || (savedDraft.text.length === 0 && Boolean(localRating?.comment));
      setDraftPersisted(store.kept.peek() && !usedLocalFallback);
    } else if (localRating) {
      seedDraftFrom(localRating.stars, localRating.comment);
    } else if (opinion) {
      seedDraftFrom(opinion.stars, opinion.text ?? '', true);
    } else {
      draftFromOpinionRef.current = false;
      setDraftPersisted(false);
      setStars(undefined);
      setRawText('');
    }

    if (!me) {
      setStep(store.isAdult() ? 'sign_in' : 'ask_year');
      return;
    }
    if (me.kind !== null && me.kind !== 'adult') {
      setStep('not_allowed');
      return;
    }
    if (me.age === 'none') {
      if (store.isAdult()) proceedAsSignedIn(me, false);
      else setStep('ask_year');
      return;
    }
    setStep('edit');
  };

  const handleYearSubmit = () => {
    const outcome = evaluateBirthYear(yearInput, yearNow());
    if (outcome === 'invalid') {
      setYearError(true);
      return;
    }
    // Clear the birth year field immediately; it is never kept or sent.
    setYearInput('');
    setYearError(false);
    if (outcome === 'minor') {
      setStep('not_old_enough');
      return;
    }
    store.setAdult(true);
    if (!me) {
      setStep('sign_in');
    } else {
      proceedAsSignedIn(me, false);
    }
  };

  const beginSignIn = (force: boolean) => {
    if (!store.isAdult()) {
      setStep('ask_year');
      return;
    }
    const clean = cleanOpinionText(rawText);
    if (stars !== undefined || clean.length > 0) {
      persistDraft(stars ?? null, clean);
    }
    store.setPendingGame(gameId);
    if (!force && !store.kept.peek()) {
      setStep('sign_in_unsaved');
      return;
    }
    setStep('redirecting');
    onNavigate(buildLoginUrl(defaultReturnTo()));
  };

  const handleReviewSubmit = () => {
    if (!stars) {
      setStarsMissing(true);
      return;
    }
    setStarsMissing(false);
    const clean = cleanOpinionText(rawText);
    setRawText(clean);
    persistDraft(stars, clean);
    setErrorCode(null);
    setStep('review');
  };

  const verifyViaMineAll = (targetStars: Stars | undefined, targetText: string) => {
    const gen = sessionGenRef.current;
    const reqSession = store.getSession();
    void client.getMineAll().then((result) => {
      publishIfUnauthenticated(result, store, reqSession, sessionSourceRef.current);
      if (!aliveRef.current || gen !== sessionGenRef.current) return;
      if (!result.ok) {
        if (result.code === 'unauthenticated') {
          handleUnauthenticated(true);
          return;
        }
        setErrorCode(mapFailureCode(result, me));
        setStep('uncertain');
        return;
      }
      const found = result.value.find((item) => item.target.id === gameId) ?? null;
      if (found && targetStars && sameDraftAndOpinion(targetStars, targetText, found)) {
        setOpinion(found);
        setErrorCode(null);
        setUnconfirmedMatch(true);
        setStep('sent');
        loadPublic();
      } else {
        setErrorCode('network');
        setStep('uncertain');
      }
    });
  };

  const confirmSend = () => {
    if (!stars) {
      setStep('edit');
      return;
    }
    const clean = cleanOpinionText(rawText);
    persistDraft(stars, clean);
    setErrorCode(null);
    setStatusNotice(null);
    setStep('sending');
    const gen = sessionGenRef.current;
    const reqSession = store.getSession();
    void client.putRating({
      id: gameId,
      stars,
      text: clean.length > 0 ? clean : null,
      version: resolvedVersion,
    }).then((result) => {
      publishIfUnauthenticated(result, store, reqSession, sessionSourceRef.current);
      if (!aliveRef.current || gen !== sessionGenRef.current) return;
      if (result.ok) {
        draftFromOpinionRef.current = false;
        setDraftPersisted(false);
        store.clearDraft(gameId);
        setOpinion(result.value);
        setUnconfirmedMatch(false);
        setErrorCode(null);
        setStep('sent');
        loadPublic();
        return;
      }
      if (result.code === 'network') {
        verifyViaMineAll(stars, clean);
        return;
      }
      if (result.code === 'unauthenticated') {
        handleUnauthenticated(true);
        return;
      }
      setErrorCode(mapFailureCode(result, me));
      setStep('review');
    });
  };

  const handleWithdraw = () => {
    setErrorCode(null);
    setStatusNotice(null);
    setStep('withdrawing');
    const gen = sessionGenRef.current;
    const reqSession = store.getSession();
    void client.deleteRating(gameId).then((result) => {
      publishIfUnauthenticated(result, store, reqSession, sessionSourceRef.current);
      if (!aliveRef.current || gen !== sessionGenRef.current) return;
      if (result.ok) {
        draftFromOpinionRef.current = false;
        setDraftPersisted(false);
        setUnconfirmedMatch(false);
        setOpinion(null);
        setBackupsUntil(result.value.backupsUntil);
        setStep('withdrawn');
        loadPublic();
        return;
      }
      if (result.code === 'not_found') {
        draftFromOpinionRef.current = false;
        setDraftPersisted(false);
        setUnconfirmedMatch(false);
        setOpinion(null);
        setStatusNotice(texts.alreadyGone);
        setStep('idle');
        loadPublic();
        return;
      }
      if (result.code === 'unauthenticated') {
        handleUnauthenticated(true);
        return;
      }
      setErrorCode(mapFailureCode(result, me));
      setStep('sent');
    });
  };

  const handleLoadMore = () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setTextsError(null);
    void client.getTexts(gameId, nextCursor, 20).then((result) => {
      if (!aliveRef.current) return;
      setLoadingMore(false);
      if (!result.ok) {
        setTextsError(result.code);
        if (result.code === 'invalid_cursor') setNextCursor(null);
        return;
      }
      setPublicTexts((prev) => [...prev, ...result.value.items]);
      setNextCursor(result.value.nextCursor);
    });
  };

  const handleRestartTexts = () => {
    setTextsError(null);
    setPublicTexts([]);
    setNextCursor(null);
    void client.getTexts(gameId, null, 20).then((result) => {
      if (!aliveRef.current) return;
      if (!result.ok) {
        setTextsError(result.code);
        return;
      }
      setPublicTexts(result.value.items);
      setNextCursor(result.value.nextCursor);
    });
  };

  const closeToIdle = () => {
    setYearInput('');
    setYearError(false);
    setStarsMissing(false);
    setErrorCode(null);
    setUnconfirmedMatch(false);
    setStep('idle');
  };

  const draftIsStored = draftPersisted && !draftFromOpinionRef.current && store.kept.value;

  const renderStep = () => {
    switch (step) {
      case 'idle':
        return (
          <>
            {opinion && (
              <div class="account-card">
                <StarsShown stars={opinion.stars} />
                {opinion.text !== null && (
                  <>
                    <p class="account-text" dir="auto">{opinion.text}</p>
                    {opinion.textState !== null && (
                      <p class="account-badge">{textStateLabel(opinion.textState)}</p>
                    )}
                  </>
                )}
              </div>
            )}
            <div class="actions">
              <button type="button" class="button button-secondary" ref={sendBtnRef} onClick={startSend}>
                {opinion ? texts.editAgain : texts.sendButton}
              </button>
              {opinion && (
                <Button onClick={handleWithdraw}>{texts.withdraw}</Button>
              )}
              {me && (
                <Button onClick={() => setShowMyData(true)}>{texts.myDataButton}</Button>
              )}
            </div>
          </>
        );

      case 'ask_year':
        return (
          <form
            class="account-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleYearSubmit();
            }}
          >
            <h3 ref={headingRef} tabIndex={-1}>{texts.yearTitle}</h3>
            <div class="account-field">
              <label for={`${id}-year`}>{texts.yearLabel}</label>
              <input
                id={`${id}-year`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={yearInput}
                aria-invalid={yearError ? 'true' : undefined}
                aria-describedby={`${id}-year-note${yearError ? ` ${id}-year-err` : ''}`}
                onInput={(event) => setYearInput(event.currentTarget.value)}
              />
              <p class="account-note" id={`${id}-year-note`}>{texts.yearNotKept}</p>
              {yearError && (
                <p class="account-error" id={`${id}-year-err`} role="alert">
                  {texts.yearInvalid(yearNow())}
                </p>
              )}
            </div>
            <div class="actions">
              <Button type="submit" tone="primary">{texts.yearSubmit}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </form>
        );

      case 'not_old_enough':
        return <NotOldEnough headingRef={headingRef} onClose={closeToIdle} />;

      case 'not_allowed':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.notAllowedTitle}</h3>
            <p>{texts.notAllowedBody}</p>
            <div class="actions">
              {me && <Button onClick={() => setShowMyData(true)}>{texts.myDataButton}</Button>}
              <Button onClick={closeToIdle}>{texts.close}</Button>
            </div>
          </div>
        );

      case 'sign_in':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p>{texts.signInBody}</p>
            {errorCode && <p class="account-error" role="alert">{texts.errors[errorCode]}</p>}
            <div class="actions">
              <Button tone="primary" onClick={() => beginSignIn(false)}>{texts.signIn}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </div>
        );

      case 'sign_in_unsaved':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p class="account-error" role="alert">{texts.signInStorageRefused}</p>
            <div class="actions">
              <Button tone="primary" onClick={() => beginSignIn(true)}>{texts.signInAnyway}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </div>
        );

      case 'redirecting':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
            <p role="status">{texts.redirecting}</p>
            <a class="button button-secondary" href={buildLoginUrl(defaultReturnTo())}>
              {texts.redirectingLink}
            </a>
          </div>
        );

      case 'declaring_age':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.sectionTitle}</h3>
            <p role="status">{texts.checking}</p>
          </div>
        );

      case 'edit':
        return (
          <form
            class="account-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleReviewSubmit();
            }}
          >
            <h3 ref={headingRef} tabIndex={-1}>{texts.editTitle(gameTitle)}</h3>
            <StarsInput
              value={stars}
              errorId={starsMissing ? `${id}-stars-err` : undefined}
              onChange={(chosen) => {
                setStars(chosen);
                setStarsMissing(false);
                persistDraft(chosen, cleanOpinionText(rawText));
              }}
            />
            {starsMissing && (
              <p class="account-error" id={`${id}-stars-err`} role="alert">{texts.starsMissing}</p>
            )}
            <div class="account-field">
              <label for={`${id}-comment`}>{texts.commentLabel}</label>
              <p class="account-note" id={`${id}-personal`}>{texts.commentPersonal}</p>
              <textarea
                id={`${id}-comment`}
                rows={4}
                maxLength={MAX_OPINION_TEXT}
                aria-describedby={`${id}-personal ${id}-counter`}
                value={rawText}
                onInput={(event) => {
                  const next = event.currentTarget.value;
                  setRawText(next);
                  persistDraft(stars ?? null, next);
                }}
              />
              <p class="account-note" id={`${id}-counter`}>{texts.counter(rawText.length, MAX_OPINION_TEXT)}</p>
              <p class="visually-hidden" role="status">{rawText.length >= MAX_OPINION_TEXT && texts.full(MAX_OPINION_TEXT)}</p>
            </div>
            <p class="account-note">{texts.publicNotice}</p>
            {!store.kept.value && <p class="account-note" role="status">{texts.draftNotKept}</p>}
            <div class="actions">
              <Button type="submit" tone="primary">{texts.continue}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </form>
        );

      case 'review':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            {stars && <StarsShown stars={stars} />}
            <p class="account-text" dir="auto">{rawText.length > 0 ? rawText : texts.reviewNoComment}</p>
            <p class="account-note">{texts.publicNotice}</p>
            {errorCode && (
              <>
                <p class="account-error" role="alert">{texts.errors[errorCode]}</p>
                {draftIsStored && <p class="account-note">{texts.draftSaved}</p>}
              </>
            )}
            {!store.kept.value && <p class="account-note" role="status">{texts.draftNotKept}</p>}
            <div class="actions">
              <Button tone="primary" onClick={confirmSend}>{texts.confirmSend}</Button>
              <Button onClick={() => setStep('edit')}>{texts.back}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </div>
        );

      case 'sending':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            <p role="status">{texts.sending}</p>
          </div>
        );

      case 'uncertain':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.reviewTitle}</h3>
            <p class="account-error" role="alert">{texts.sendUncertain}</p>
            {draftIsStored && <p class="account-note">{texts.draftSaved}</p>}
            <div class="actions">
              <Button tone="primary" onClick={() => verifyViaMineAll(stars, rawText)}>{texts.checkAgain}</Button>
              <Button onClick={() => setStep('edit')}>{texts.back}</Button>
              <Button onClick={closeToIdle}>{texts.cancel}</Button>
            </div>
          </div>
        );

      case 'sent':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{unconfirmedMatch ? texts.matchingOpinionFound : texts.sentTitle}</h3>
            {opinion && (
              <>
                <StarsShown stars={opinion.stars} />
                {opinion.text !== null ? (
                  <>
                    <p class="account-text" dir="auto">{opinion.text}</p>
                    {opinion.textState !== null && (
                      <p class="account-badge" role="status">{textStateLabel(opinion.textState)}</p>
                    )}
                  </>
                ) : (
                  <p role="status">{texts.noTextSent}</p>
                )}
              </>
            )}
            {unconfirmedMatch && draftIsStored && <p class="account-note">{texts.draftSaved}</p>}
            {errorCode && <p class="account-error" role="alert">{texts.errors[errorCode]}</p>}
            <div class="actions">
              <Button onClick={() => {
                if (opinion) seedDraftFrom(opinion.stars, opinion.text ?? '', true);
                setUnconfirmedMatch(false);
                setErrorCode(null);
                setStep('edit');
              }}>
                {texts.editAgain}
              </Button>
              <Button onClick={handleWithdraw}>{texts.withdraw}</Button>
              {me && <Button onClick={() => setShowMyData(true)}>{texts.myDataButton}</Button>}
            </div>
          </div>
        );

      case 'withdrawing':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.sectionTitle}</h3>
            <p role="status">{texts.withdrawing}</p>
          </div>
        );

      case 'withdrawn':
        return (
          <div class="account-form">
            <h3 ref={headingRef} tabIndex={-1}>{texts.withdrawnTitle}</h3>
            <p role="status">{texts.withdrawnBody(backupsUntil)}</p>
            <div class="actions">
              <Button onClick={startSend}>{texts.sendButton}</Button>
              {me && <Button onClick={() => setShowMyData(true)}>{texts.myDataButton}</Button>}
            </div>
          </div>
        );
    }
  };

  return (
    <section class="account-opinions" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{texts.sectionTitle}</h2>
      {aggregate && (
        <p class="account-meta">{texts.average(formatAverage(aggregate.average), aggregate.count)}</p>
      )}
      {statusNotice && <p role="status">{statusNotice}</p>}
      {renderStep()}
      {publicTexts.length > 0 && (
        <>
          <h3>{texts.playersTexts}</h3>
          <ul class="account-list">
            {publicTexts.map((item, index) => (
              <li class="account-card" key={`${item.updatedAt}-${index}`}>
                <StarsShown stars={item.stars} />
                <p class="account-text" dir="auto">{item.text}</p>
                <p class="account-note">{item.updatedAt}</p>
              </li>
            ))}
          </ul>
          {nextCursor && (
            <Button onClick={handleLoadMore} disabled={loadingMore}>
              {loadingMore ? texts.loadingMore : texts.loadMore}
            </Button>
          )}
        </>
      )}
      {textsError && (
        <>
          <p class="account-error" role="alert">{texts.errors[textsError]}</p>
          {textsError === 'invalid_cursor' && (
            <Button onClick={handleRestartTexts}>{texts.restartList}</Button>
          )}
        </>
      )}
    </section>
  );
}
