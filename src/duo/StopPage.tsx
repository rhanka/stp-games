// One person of the operator's list closes the play between two devices, two of them open it again: docs/SERVICE_GAMES.md. The service decides everything, and asks for a sign-in that is a
// minute old at most. Nothing is done by the way back from the sign-in alone: it takes a press.
import './duo.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { language, locale } from '../core/i18n';
import { catalogueHref } from '../shell/router';
import { Icon } from '../shell/theme/Icon';
import { PATIENCE } from './players';
import { Sheet } from './Sheet';
import { texts } from './stopTexts';

/** Milliseconds: between two looks while something is still to come, and between the two people who open (`TOGETHER` of the service). */
const LOOK = 5000;
export const TOGETHER = 600_000;

type Act = 'stop' | 'first yes' | 'open';
interface State { readonly stopped: boolean; readonly cause: string | null; readonly kept: boolean; readonly waits: boolean }
interface Listed extends State { readonly id: string; readonly listed: true; readonly acts: readonly { readonly at: number; readonly you: boolean; readonly act: Act }[]; readonly told: Readonly<Record<'fr' | 'en', string>> }
type Seen = Listed | { readonly id: string; readonly listed: false };

const BY_PEOPLE = 'stopped by a person';
const LOST = 'the volume was lost, two people of GAMES_STOP_LIST have to open it';

const isState = (value: unknown): value is State => typeof (value as State | null)?.stopped === 'boolean' && typeof (value as State).kept === 'boolean' && typeof (value as State).waits === 'boolean';
const isSeen = (value: unknown): value is Seen => typeof (value as Seen | null)?.id === 'string' && ((value as Seen).listed === false || (isState(value) && Array.isArray((value as Listed).acts)));

/** What the service answers, with its status. Whatever stands in its place, or says nothing for long, is a failure. */
async function call(how: 'stop' | 'open', method: 'GET' | 'POST'): Promise<{ status: number; body: unknown }> {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), PATIENCE);
  try {
    const response = await fetch(`/api/games/${how}`, { method, cache: 'no-store', signal: late.signal, ...(method === 'POST' && { headers: { 'content-type': 'application/json' }, body: '{}' }) });
    if (response.headers.get('content-type')?.startsWith('application/json')) return { status: response.status, body: await response.json() };
    if ([401, 404, 429].includes(response.status) && !response.headers.has('content-type')) return { status: response.status, body: null };
    throw new TypeError(`Not the service: ${response.status}`);
  } finally {
    clearTimeout(timer);
  }
}

const signInHref = () => `/auth/login?return_to=${encodeURIComponent(`${location.pathname}#/arret`)}`;
const hour = (at: number) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const day = (at: number) => new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function wordsOf({ stopped, cause, kept }: State): string {
  if (!stopped) return texts.open;
  if (cause === LOST) return texts.lost;
  if (cause !== BY_PEOPLE) return texts.byItself;
  return kept ? texts.closed : texts.notKept;
}

/** In groups of four, to be read and compared. The spaces are in the drawing alone: whatever is copied has none. */
function OwnNumber({ id }: { id: string }) {
  const [copied, setCopied] = useState<'copied' | 'notCopied' | null>(null);
  const copy = async () => setCopied(await Promise.resolve().then(() => navigator.clipboard.writeText(id)).then(() => 'copied' as const, () => 'notCopied' as const));
  return (
    <>
      <p class="g-duo-number">{id.match(/.{1,4}/g)?.map((group, at) => <span key={at}>{group}</span>)}</p>
      <button type="button" class="g-chip" onClick={() => void copy()}>{texts.copy}</button>
      <p id="duo-news" role="status">{copied && texts[copied]}</p>
    </>
  );
}

export function StopPage() {
  const [seen, setSeen] = useState<Seen | null>(null);
  /** Whether the sign-in still counts. Null: not known yet. */
  const [isSigned, setSigned] = useState<boolean | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  /** Pressed once to close, and asked whether it is so. */
  const [isSure, setSure] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const here = useRef(true);
  /** What was asked before counts no more. */
  const asked = useRef(0);

  const look = async (isQuiet = false) => {
    const own = ++asked.current;
    const { status, body } = await call('stop', 'GET').catch(() => ({ status: 0, body: null }));
    if (!here.current || own !== asked.current) return;
    if (status === 200 && isSeen(body)) {
      setSeen(body);
      setSigned(true);
      if (!isQuiet) setNews(null);
    } else if (status === 401) setSigned(false);
    else if (!isQuiet) setNews(texts.failed);
  };
  useEffect(() => {
    void look();
    return () => { here.current = false; };
  }, []);
  // What another person does, and what is still to be written, comes by itself, as long as the sign-in counts.
  useEffect(() => {
    if (!isSigned || isBusy || !seen) return;
    const timer = setInterval(() => void look(true), LOOK);
    return () => clearInterval(timer);
  }, [isSigned, isBusy, seen === null]);

  // What was pressed is gone. The focus goes to the question, where a key that is still down answers nothing.
  useEffect(() => { if (isSure) question.current?.focus(); }, [isSure]);

  const act = async (how: 'stop' | 'open') => {
    if (isBusy) return;
    setBusy(true);
    setNews(null);
    asked.current++;
    const { status, body } = await call(how, 'POST').catch(() => ({ status: 0, body: null }));
    if (!here.current) return;
    setBusy(false);
    setSure(false);
    if (status === 401) return setSigned(false);
    if (status === 429) return setNews(texts.tooMany);
    if (isState(body)) {
      setSeen((before) => (before?.listed ? { ...before, stopped: body.stopped, cause: body.cause, kept: body.kept, waits: body.waits } : before));
      if (how === 'open' && status === 503) setNews(texts.notOpened);
      return look(true); // the acts, and until when the second person can come
    }
    if (status === 404) return look();
    setNews(texts.failed);
  };

  const listed = seen?.listed ? seen : null;
  const isOpening = listed?.stopped && (listed.cause === BY_PEOPLE || listed.cause === LOST);
  const first = listed?.waits ? listed.acts.find(({ act: one }) => one === 'first yes') : undefined;
  return (
    <Sheet title={texts.title} isAlone onBack={() => { location.hash = catalogueHref; }}>
      {!seen && <p>{texts.why}</p>}
      {listed && <p class="g-duo-state" role="status"><strong>{wordsOf(listed)}</strong></p>}
      {isOpening && <p>{first ? (first.you ? texts.yours : texts.theirs)(hour(first.at + TOGETHER)) : texts.two}</p>}
      {news !== null && <p role="alert">{news}</p>}
      {isSigned === null && news === null && <p role="status">{texts.loading}</p>}
      {isSigned === null && news !== null && <button type="button" class="g-chip" onClick={() => { setNews(null); void look(); }}>{texts.retry}</button>}
      {isSigned === false && <p>{seen ? texts.again : texts.first}</p>}
      {isSigned === false && <a class="g-chip" href={signInHref()}><Icon name="adult" />{texts.signIn}</a>}
      {isSigned && listed && isOpening && !first?.you && <button type="button" class="g-chip" aria-disabled={isBusy} onClick={() => void act('open')}>{isBusy ? texts.loading : texts.reopen}</button>}
      {isSigned && listed && !isOpening && !isSure && <button type="button" class="g-chip g-duo-danger" onClick={() => setSure(true)}><Icon name="close" />{texts.close}</button>}
      {isSigned && listed && !isOpening && isSure && (
        <>
          <p ref={question} tabIndex={-1} class="g-duo-sure">{texts.sure}</p>
          <div class="g-duo-two">
            <button type="button" class="g-chip g-duo-danger" aria-disabled={isBusy} onClick={() => void act('stop')}><Icon name="close" />{isBusy ? texts.loading : texts.close}</button>
            {!isBusy && <button type="button" class="g-chip" onClick={() => setSure(false)}>{texts.cancel}</button>}
          </div>
        </>
      )}
      {seen && !seen.listed && (
        <>
          <p>{texts.notListed}</p>
          <h2>{texts.number}</h2>
          <OwnNumber id={seen.id} />
          <p>{texts.aloud}</p>
        </>
      )}
      {listed && listed.acts.length > 0 && (
        <>
          <h2>{texts.acts}</h2>
          <ul class="g-duo-acts">
            {listed.acts.slice(0, 6).map(({ at, you, act: one }) => <li key={`${at} ${one}`}><time dateTime={new Date(at).toISOString()}>{day(at)}</time> {(you ? texts.you : texts.other)[one]}</li>)}
          </ul>
        </>
      )}
      {listed && <p class="g-duo-note">{listed.told[language]}</p>}
    </Sheet>
  );
}
