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
}: MyOpinionsProps) {
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevViewRef = useRef<ViewState>('loading');

  const [view, setView] = useState<ViewState>('loading');
  const [me, setMe] = useState<MeResponse | null>(null);
  const [items, setItems] = useState<readonly Opinion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [exported, setExported] = useState<ExportResponse | null>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => () => {
    if (exportUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(exportUrl);
    }
  }, [exportUrl]);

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
    const meRes = await client.getMe();
    if (!meRes.ok) {
      if (meRes.error === 'unauthenticated') {
        setMe(null);
        setItems([]);
        setView('unauthenticated');
        return;
      }
      setView('silent');
      return;
    }
    setMe(meRes.value);
    const listRes = await client.getMineAll();
    if (!listRes.ok) {
      if (listRes.error === 'unauthenticated') {
        setMe(null);
        setItems([]);
        setView('unauthenticated');
        return;
      }
      // Still allow export/erase even when mine/all fails (both work whatever age says).
      if (listRes.error === 'adult_required' && meRes.value.age === 'declared') {
        setItems([]);
        setError(texts.realCheckBody);
        setView('ready');
        return;
      }
      setView('silent');
      return;
    }
    setItems(listRes.value.items);
    setView('ready');
  };

  useEffect(() => {
    void load();
  }, [client]);

  const showError = (code: OpinionError) => {
    if (code === 'adult_required' && me?.age === 'declared') {
      setError(texts.realCheckBody);
      return;
    }
    setError(texts.errorMessage(code));
  };

  const handleWithdraw = async (gameId: string) => {
    setBusyId(gameId);
    setError(null);
    setStatus(null);
    const res = await client.deleteRating(gameId);
    setBusyId(null);
    if (res.ok) {
      setItems((prev) => prev.filter((item) => item.target.id !== gameId));
      setStatus(texts.withdrawnBody);
      return;
    }
    if (res.error === 'not_found') {
      setItems((prev) => prev.filter((item) => item.target.id !== gameId));
      setStatus(texts.alreadyGone);
      return;
    }
    if (res.error === 'unauthenticated') {
      setView('unauthenticated');
      return;
    }
    showError(res.error);
  };

  const handleExport = async () => {
    setError(null);
    setStatus(null);
    const res = await client.exportMyData();
    if (!res.ok) {
      if (res.error === 'unauthenticated') {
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
    if (res.ok) {
      draftStore.resetAfterErase();
      setItems([]);
      setMe(null);
      setExported(null);
      setView('erased');
      return;
    }
    if (res.error === 'unauthenticated') {
      setView('unauthenticated');
      return;
    }
    setError(texts.eraseError);
    setView('ready');
  };

  const handleSignOut = async () => {
    setError(null);
    setStatus(null);
    const res = await client.endSession();
    if (res.ok || res.error === 'unauthenticated') {
      draftStore.setAdult(false);
      draftStore.setReturning(null);
      setMe(null);
      setItems([]);
      setExported(null);
      setView('signed_out');
      return;
    }
    // Any other result leaves the person signed in: say so and keep adult flag.
    setError(texts.stillSignedIn);
  };

  const formatDay = (iso: string) => iso.slice(0, 10);

  return (
    <section class="my-opinions" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} ref={view === 'loading' || view === 'ready' ? headingRef : undefined} tabIndex={-1}>
        {texts.myTitle}
      </h2>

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
          <h3 ref={headingRef} tabIndex={-1}>{texts.signedOutTitle}</h3>
          <p role="status">{texts.signedOutBody}</p>
        </>
      )}

      {view === 'erasing' && <p role="status">{texts.checking}</p>}

      {view === 'erased' && (
        <>
          <h3 ref={headingRef} tabIndex={-1}>{texts.erasedTitle}</h3>
          <p role="status">{texts.erasedBody}</p>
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

          {items.length === 0 ? (
            <p>{texts.myEmpty}</p>
          ) : (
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
