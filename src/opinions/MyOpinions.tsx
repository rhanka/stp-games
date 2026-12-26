import './opinions.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { STARS, type Stars } from '../shell/ratings/store';
import {
  createOpinionsClient,
  type ExportResponse,
  type MeResponse,
  type Opinion,
  type OpinionError,
  type OpinionsClient,
  type Result,
} from './client';
import { opinionsDraft, type DraftStore } from './draft';
import { loginUrl } from './flow';
import { texts } from './texts';

export interface MyOpinionsProps {
  readonly returnTo?: string | undefined;
  readonly client?: OpinionsClient | undefined;
  readonly draftStore?: DraftStore | undefined;
  readonly titleFor?: ((gameId: string) => string) | undefined;
  readonly onNavigate?: ((url: string) => void) | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly onSessionEnded?: ((reason: 'signed_out' | 'erased') => void) | undefined;
}

export type MyOpinionsLoadOutcome =
  | { readonly view: 'silent' }
  | { readonly view: 'unauthenticated'; readonly me: null; readonly items: readonly Opinion[]; readonly listLoaded: false; readonly error: null }
  | { readonly view: 'ready'; readonly me: MeResponse; readonly items: readonly Opinion[]; readonly listLoaded: boolean; readonly error: string | null };

/** Keeps export and erasure available whenever `me` succeeds, whatever `age` says or `mine/all` returns. */
export function resolveMyOpinionsLoad(
  meRes: Result<MeResponse>,
  listRes: Result<{ readonly items: readonly Opinion[] }> | null,
): MyOpinionsLoadOutcome {
  if (!meRes.ok) {
    if (meRes.error === 'unauthenticated') {
      return { view: 'unauthenticated', me: null, items: [], listLoaded: false, error: null };
    }
    return { view: 'silent' };
  }
  if (listRes === null || !listRes.ok) {
    if (listRes !== null && listRes.error === 'unauthenticated') {
      return { view: 'unauthenticated', me: null, items: [], listLoaded: false, error: null };
    }
    const error = listRes !== null && listRes.error === 'adult_required' && meRes.value.age === 'declared'
      ? texts.realCheckBody
      : texts.listUnavailable;
    return { view: 'ready', me: meRes.value, items: [], listLoaded: false, error };
  }
  return { view: 'ready', me: meRes.value, items: listRes.value.items, listLoaded: true, error: null };
}

export type SignOutOutcome =
  | { readonly status: 'signed_out'; readonly clearDevice: true; readonly message: string }
  | { readonly status: 'already_signed_out'; readonly clearDevice: true; readonly message: string }
  | { readonly status: 'still_signed_in'; readonly clearDevice: false; readonly message: string };

/** Maps `POST /session/end` responses: `204` signed out, `401` was no longer signed in, else still signed in. */
export function resolveSignOutResult(res: Result<null>): SignOutOutcome {
  if (res.ok) {
    return { status: 'signed_out', clearDevice: true, message: texts.signedOutBody };
  }
  if (res.error === 'unauthenticated') {
    return { status: 'already_signed_out', clearDevice: true, message: texts.alreadySignedOutBody };
  }
  return { status: 'still_signed_in', clearDevice: false, message: texts.stillSignedIn };
}

type ViewState =
  | 'loading'
  | 'silent'
  | 'unauthenticated'
  | 'ready'
  | 'confirm_erase'
  | 'erasing'
  | 'erased'
  | 'signed_out';

function StarMark({ on }: { on: boolean }) {
  return (
    <svg class={on ? 'star star-on' : 'star'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1L7.6 14 3 9.6l6.3-.8z" />
    </svg>
  );
}

function StarsRow({ stars }: { stars: Stars }) {
  return (
    <span class="stars-shown">
      <span class="visually-hidden">{texts.stars(stars)}</span>
      <span class="stars-row">{STARS.map((star) => <StarMark key={star} on={star <= stars} />)}</span>
    </span>
  );
}

const defaultClient = createOpinionsClient();
const defaultNavigate = (url: string) => {
  if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
    window.location.assign(url);
  }
};

/** Manages all sent opinions of the signed-in person: list, withdraw, export, confirmed erase and sign-out. */
export function MyOpinions({
  returnTo = '/',
  client = defaultClient,
  draftStore = opinionsDraft,
  titleFor = (gameId) => gameId,
  onNavigate = defaultNavigate,
  onBack,
  onSessionEnded,
}: MyOpinionsProps) {
  const id = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const aliveRef = useRef(true);
  const hasFocusedMountRef = useRef(false);
  const prevViewRef = useRef<ViewState>('loading');

  const [view, setView] = useState<ViewState>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [items, setItems] = useState<readonly Opinion[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [exported, setExported] = useState<ExportResponse | null>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [erasedBackupsUntil, setErasedBackupsUntil] = useState<string | null>(null);
  const [signedOutReason, setSignedOutReason] = useState<'signed_out' | 'already_signed_out'>('signed_out');

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => () => {
    if (exportUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(exportUrl);
    }
  }, [exportUrl]);

  useEffect(() => {
    if (onBack && !hasFocusedMountRef.current) {
      hasFocusedMountRef.current = true;
      titleRef.current?.focus();
    }
  }, [onBack]);

  useEffect(() => {
    if (prevViewRef.current !== view) {
      prevViewRef.current = view;
      headingRef.current?.focus();
    }
  }, [view]);

  const load = async () => {
    setView('loading');
    setError(null);
    setStatus(null);
    setListLoaded(false);
    const meRes = await client.getMe();
    if (!aliveRef.current) return;
    const listRes = meRes.ok ? await client.getMineAll() : null;
    if (!aliveRef.current) return;
    const outcome = resolveMyOpinionsLoad(meRes, listRes);
    if (outcome.view === 'silent') {
      setView('silent');
      return;
    }
    if (outcome.view === 'unauthenticated') {
      onSessionEnded?.('signed_out');
      setMe(null);
      setItems([]);
      setListLoaded(false);
      setView('unauthenticated');
      return;
    }
    setMe(outcome.me);
    setItems(outcome.items);
    setListLoaded(outcome.listLoaded);
    setError(outcome.error);
    setView('ready');
  };

  useEffect(() => {
    void load();
  }, [client]);

  const showError = (code: OpinionError) => {
    if (code === 'adult_required') {
      setError(me?.age === 'declared' ? texts.realCheckBody : texts.listUnavailable);
      return;
    }
    setError(texts.errorMessage(code));
  };

  const handleWithdraw = async (gameId: string) => {
    setBusyId(gameId);
    setError(null);
    setStatus(null);
    const res = await client.deleteRating(gameId);
    if (!aliveRef.current) return;
    setBusyId(null);
    if (res.ok) {
      setItems((prev) => prev.filter((item) => item.target.id !== gameId));
      setStatus(texts.withdrawnBody(res.value.backupsUntil));
      return;
    }
    if (res.error === 'not_found') {
      setItems((prev) => prev.filter((item) => item.target.id !== gameId));
      setStatus(texts.alreadyGone);
      return;
    }
    if (res.error === 'unauthenticated') {
      onSessionEnded?.('signed_out');
      setMe(null);
      setItems([]);
      setView('unauthenticated');
      return;
    }
    showError(res.error);
  };

  const handleExport = async () => {
    setError(null);
    setStatus(null);
    const res = await client.exportMyData();
    if (!aliveRef.current) return;
    if (!res.ok) {
      if (res.error === 'unauthenticated') {
        onSessionEnded?.('signed_out');
        setMe(null);
        setItems([]);
        setView('unauthenticated');
        return;
      }
      setError(texts.exportError);
      return;
    }
    if (exportUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(exportUrl);
    }
    setExported(res.value);
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([JSON.stringify(res.value, null, 2)], { type: 'application/json' });
      setExportUrl(URL.createObjectURL(blob));
    } else {
      setExportUrl(null);
    }
    setStatus(texts.exportReady);
  };

  const handleErase = async () => {
    setView('erasing');
    setError(null);
    setStatus(null);
    const res = await client.eraseMyData();
    // The device follows the answer even when the player has left this page.
    if (res.ok) {
      draftStore.resetAfterErase();
      onSessionEnded?.('erased');
      if (!aliveRef.current) return;
      setItems([]);
      setMe(null);
      setExported(null);
      setErasedBackupsUntil(res.value.backupsUntil);
      setView('erased');
      return;
    }
    if (res.error === 'unauthenticated') {
      onSessionEnded?.('signed_out');
      if (!aliveRef.current) return;
      setMe(null);
      setItems([]);
      setView('unauthenticated');
      return;
    }
    if (!aliveRef.current) return;
    setError(texts.eraseError);
    setView('ready');
  };

  const handleSignOut = async () => {
    setError(null);
    setStatus(null);
    const res = await client.endSession();
    const outcome = resolveSignOutResult(res);
    if (outcome.clearDevice) {
      draftStore.setAdult(false);
      draftStore.setReturning(null);
      onSessionEnded?.('signed_out');
      if (!aliveRef.current) return;
      setMe(null);
      setItems([]);
      setExported(null);
      setSignedOutReason(outcome.status === 'already_signed_out' ? 'already_signed_out' : 'signed_out');
      setView('signed_out');
      return;
    }
    if (!aliveRef.current) return;
    // Any other result leaves the person signed in: say so and keep adult flag.
    setError(outcome.message);
  };

  const formatDay = (iso: string) => iso.slice(0, 10);

  return (
    <section class="my-opinions" aria-labelledby={`${id}-title`}>
      <h2
        id={`${id}-title`}
        ref={(node) => {
          titleRef.current = node;
          if (view === 'loading' || view === 'ready') headingRef.current = node;
        }}
        tabIndex={-1}
      >
        {texts.myTitle}
      </h2>

      {onBack && (
        <div class="op-actions">
          <button type="button" class="op-btn" onClick={onBack}>
            {texts.backToPanel}
          </button>
        </div>
      )}

      {view === 'loading' && <p role="status">{texts.checking}</p>}

      {view === 'silent' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>{texts.silentTitle}</h3>
          <p class="op-error" role="alert">{texts.silentBody}</p>
          <div class="op-actions">
            <button type="button" class="op-btn" onClick={() => void load()}>{texts.retry}</button>
          </div>
        </>
      )}

      {view === 'unauthenticated' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>{texts.signInTitle}</h3>
          <p>{texts.signInBody}</p>
          <div class="op-actions">
            <button type="button" class="op-btn op-btn-primary" onClick={() => onNavigate(loginUrl(returnTo))}>
              {texts.signIn}
            </button>
          </div>
        </>
      )}

      {view === 'signed_out' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>
            {signedOutReason === 'already_signed_out' ? texts.alreadySignedOutTitle : texts.signedOutTitle}
          </h3>
          <p role="status">
            {signedOutReason === 'already_signed_out' ? texts.alreadySignedOutBody : texts.signedOutBody}
          </p>
        </>
      )}

      {view === 'erasing' && <p role="status">{texts.checking}</p>}

      {view === 'erased' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>{texts.erasedTitle}</h3>
          <p role="status">{texts.erasedBody(erasedBackupsUntil)}</p>
        </>
      )}

      {view === 'confirm_erase' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>{texts.eraseConfirmTitle}</h3>
          <p>{texts.eraseConfirmBody}</p>
          <div class="op-actions">
            <button type="button" class="op-btn op-btn-primary" onClick={() => void handleErase()}>
              {texts.eraseConfirmAction}
            </button>
            <button type="button" class="op-btn" onClick={() => setView('ready')}>
              {texts.cancel}
            </button>
          </div>
        </>
      )}

      {view === 'ready' && (
        <>
          {error && <p class="op-error" role="alert">{error}</p>}
          {status && <p role="status">{status}</p>}

          {listLoaded && items.length === 0 && (
            <p>{texts.myEmpty}</p>
          )}

          {items.length > 0 && (
            <ul class="op-list">
              {items.map((item) => (
                <li class="op-card" key={item.reference}>
                  <strong>{texts.myGameLabel(titleFor(item.target.id))}</strong>
                  <StarsRow stars={item.stars} />
                  {item.text !== null && item.textState !== null ? (
                    <>
                      <p class="op-text" dir="auto">{item.text}</p>
                      <span class="op-badge">{texts.textStateLabel(item.textState)}</span>
                    </>
                  ) : (
                    <span class="op-note">{texts.noTextSent}</span>
                  )}
                  <p class="op-meta">
                    {texts.myUpdated(formatDay(item.updatedAt))}
                    {item.version ? ` · ${texts.myVersion(item.version)}` : ''}
                  </p>
                  <div class="op-actions">
                    <button
                      type="button"
                      class="op-btn"
                      disabled={busyId === item.target.id}
                      onClick={() => void handleWithdraw(item.target.id)}
                    >
                      {texts.withdraw}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {exported && (
            <>
              <pre class="op-export-box">{JSON.stringify(exported, null, 2)}</pre>
              {exportUrl && (
                <a class="op-link" href={exportUrl} download="mes-avis.json">
                  {texts.exportDownload}
                </a>
              )}
            </>
          )}

          <div class="op-actions">
            {!listLoaded && (
              <button type="button" class="op-btn" onClick={() => void load()}>
                {texts.retry}
              </button>
            )}
            <button type="button" class="op-btn" onClick={() => void handleExport()}>
              {texts.exportButton}
            </button>
            <button type="button" class="op-btn" onClick={() => { setError(null); setStatus(null); setView('confirm_erase'); }}>
              {texts.eraseButton}
            </button>
            <button type="button" class="op-btn" onClick={() => void handleSignOut()}>
              {texts.signOut}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
