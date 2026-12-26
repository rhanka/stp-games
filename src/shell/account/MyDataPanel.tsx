import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Button } from '../components';
import { useHold } from '../hold';
import { StarsShown } from '../ratings/Stars';
import type {
  AccountClient,
  AgeState,
  ApiFailure,
  ApiResult,
  EraseResult,
  ExportData,
  Opinion,
  SessionEndResult,
} from './client';
import { accountStore, publishIfUnauthenticated, publishSessionEnd, type AccountStore } from './storage';
import { texts, type ErrorCode } from './texts';

export interface MyDataPanelProps {
  readonly client: AccountClient;
  readonly store?: AccountStore;
  readonly gameId?: string;
  readonly age: AgeState;
  readonly titleFor: (gameId: string) => string;
  readonly onBack: () => void;
  readonly onErased: (backupsUntil: string | null) => void;
  readonly onSignedOut: (already: boolean) => void;
  readonly onUnauthenticated?: () => void;
  readonly getSessionGen?: () => number;
  readonly sessionSource?: object;
}

function errorKey(failure: ApiFailure, age: AgeState): ErrorCode {
  if (failure.code === 'adult_required' && age === 'declared') return 'adult_verification_required';
  return failure.code;
}

function textStateLabel(state: string): string {
  if (state === 'received') return texts.textStateReceived;
  if (state === 'approved') return texts.textStateApproved;
  if (state === 'refused') return texts.textStateRefused;
  return texts.textStateUnknown;
}

function exportAgeLabel(age: AgeState): string {
  if (age === 'verified') return texts.exportAgeVerified;
  if (age === 'declared') return texts.exportAgeDeclared;
  return texts.exportAgeNone;
}

function finishErase(
  client: AccountClient,
  store: AccountStore,
  expectedSession: number,
  gameId?: string,
  source?: object,
): Promise<ApiResult<EraseResult>> {
  return client.eraseData().then((result) => {
    if (result.ok) publishSessionEnd(store, expectedSession, gameId, source);
    else publishIfUnauthenticated(result, store, expectedSession, source);
    return result;
  });
}

function finishSignOut(
  client: AccountClient,
  store: AccountStore,
  expectedSession: number,
  source?: object,
): Promise<SessionEndResult> {
  return client.endSession().then((result) => {
    if (result.ok) publishSessionEnd(store, expectedSession, undefined, source);
    return result;
  });
}

export function MyDataPanel({
  client,
  store = accountStore,
  gameId,
  age,
  titleFor,
  onBack,
  onErased,
  onSignedOut,
  onUnauthenticated,
  getSessionGen,
  sessionSource,
}: MyDataPanelProps) {
  useHold();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const aliveRef = useRef(true);
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;
  const getSessionGenRef = useRef(getSessionGen);
  getSessionGenRef.current = getSessionGen;
  const sessionSourceRef = useRef(sessionSource);
  sessionSourceRef.current = sessionSource;

  const [opinions, setOpinions] = useState<readonly Opinion[] | null>(null);
  const [listError, setListError] = useState<ErrorCode | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<ExportData | null>(null);
  const [exportError, setExportError] = useState<ErrorCode | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [eraseError, setEraseError] = useState<ErrorCode | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    headingRef.current?.focus();
    const reqGen = getSessionGenRef.current?.();
    const reqSession = store.getSession();
    const source = sessionSourceRef.current;
    void client.getMineAll().then((result) => {
      publishIfUnauthenticated(result, store, reqSession, source);
      if (!aliveRef.current || (getSessionGenRef.current && getSessionGenRef.current() !== reqGen)) return;
      if (result.ok) {
        setOpinions(result.value);
        setListError(null);
      } else if (result.code === 'unauthenticated' && onUnauthenticatedRef.current) {
        onUnauthenticatedRef.current();
      } else {
        setOpinions([]);
        setListError(errorKey(result, age));
      }
    });
    return () => {
      aliveRef.current = false;
    };
  }, [client, store, age]);

  const handleExport = () => {
    setExporting(true);
    setExportError(null);
    const reqGen = getSessionGenRef.current?.();
    const reqSession = store.getSession();
    const source = sessionSourceRef.current;
    void client.exportData().then((result) => {
      publishIfUnauthenticated(result, store, reqSession, source);
      if (!aliveRef.current || (getSessionGenRef.current && getSessionGenRef.current() !== reqGen)) return;
      setExporting(false);
      if (result.ok) setExported(result.value);
      else if (result.code === 'unauthenticated' && onUnauthenticatedRef.current) onUnauthenticatedRef.current();
      else setExportError(errorKey(result, age));
    });
  };

  const handleDownload = () => {
    if (!exported || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    try {
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', 'stp-games-export.json');
      link.click();
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
    } catch {
      // Inline export remains visible if downloads are unavailable.
    }
  };

  const handleErase = () => {
    setErasing(true);
    setEraseError(null);
    const reqGen = getSessionGenRef.current?.();
    const reqSession = store.getSession();
    void finishErase(client, store, reqSession, gameId, sessionSourceRef.current).then((result) => {
      if (getSessionGenRef.current && getSessionGenRef.current() !== reqGen) return;
      if (result.ok) {
        if (aliveRef.current) {
          setErasing(false);
          setConfirmErase(false);
        }
        onErased(result.value.backupsUntil);
        return;
      }
      if (result.code === 'unauthenticated' && onUnauthenticatedRef.current) {
        onUnauthenticatedRef.current();
        return;
      }
      if (!aliveRef.current) return;
      setErasing(false);
      setEraseError(errorKey(result, age));
    });
  };

  const handleSignOut = () => {
    setSigningOut(true);
    setSignOutError(null);
    const reqGen = getSessionGenRef.current?.();
    const reqSession = store.getSession();
    void finishSignOut(client, store, reqSession, sessionSourceRef.current).then((result) => {
      if (getSessionGenRef.current && getSessionGenRef.current() !== reqGen) return;
      if (result.ok) {
        if (aliveRef.current) setSigningOut(false);
        onSignedOut(result.status === 401);
        return;
      }
      if (!aliveRef.current) return;
      setSigningOut(false);
      setSignOutError(texts.signOutFailed);
    });
  };

  const canDownload =
    typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

  return (
    <section class="account-opinions" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1}>{texts.myDataTitle}</h2>

      <div class="actions">
        <Button onClick={onBack}>{texts.back}</Button>
        <Button onClick={handleExport} disabled={exporting}>
          {exporting ? texts.exporting : texts.exportButton}
        </Button>
        <Button onClick={handleSignOut} disabled={signingOut}>
          {signingOut ? texts.signingOut : texts.signOutButton}
        </Button>
      </div>

      {signOutError && <p class="account-error" role="alert">{signOutError}</p>}
      {exportError && <p class="account-error" role="alert">{texts.errors[exportError]}</p>}

      {exported && (
        <div class="account-card">
          <h3>{texts.exportTitle}</h3>
          <p class="account-note">{texts.exportDate(exported.exportedAt)}</p>
          <p class="account-note">{exportAgeLabel(exported.age)}</p>
          <p class="account-note">{texts.exportCount(exported.opinions.length)}</p>
          <pre class="account-export">{JSON.stringify(exported, null, 2)}</pre>
          {canDownload && (
            <Button onClick={handleDownload}>{texts.exportDownload}</Button>
          )}
        </div>
      )}

      <h3>{texts.myOpinionsList}</h3>
      {opinions === null && <p role="status">{texts.myDataLoading}</p>}
      {listError && <p class="account-error" role="alert">{texts.errors[listError]}</p>}
      {opinions !== null && opinions.length === 0 && !listError && <p>{texts.myDataEmpty}</p>}
      {opinions !== null && opinions.length > 0 && (
        <ul class="account-list">
          {opinions.map((item) => (
            <li class="account-card" key={item.reference}>
              <strong>{titleFor(item.target.id)}</strong>
              <StarsShown stars={item.stars} />
              {item.text !== null && (
                <>
                  <p class="account-text" dir="auto">{item.text}</p>
                  {item.textState !== null && (
                    <p class="account-badge">{textStateLabel(item.textState)}</p>
                  )}
                </>
              )}
              <p class="account-note">{item.updatedAt}</p>
            </li>
          ))}
        </ul>
      )}

      {!confirmErase ? (
        <div class="actions">
          <Button onClick={() => { setEraseError(null); setConfirmErase(true); }}>
            {texts.eraseButton}
          </Button>
        </div>
      ) : (
        <div class="account-confirm">
          <p>{texts.eraseConfirmText}</p>
          {eraseError && <p class="account-error" role="alert">{texts.errors[eraseError]}</p>}
          <div class="actions">
            <Button tone="primary" onClick={handleErase} disabled={erasing}>
              {erasing ? texts.erasing : texts.eraseConfirmButton}
            </Button>
            <Button onClick={() => { setConfirmErase(false); setEraseError(null); }} disabled={erasing}>
              {texts.cancel}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
