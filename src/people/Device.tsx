// `device`: a device that nobody holds shows six digits, until the phone of a parent has typed them. Then it says whose it is, so that everybody sees if it went to the wrong family.
import { useEffect, useRef, useState } from 'preact/hooks';
import { type Answer, calls, type Digits, inTime, type Person, type Why } from './calls';
import { Chip, hourOf, Main, nameOf, Page, Shown, Sure, Trouble, useLook } from './parts';
import { texts } from './texts';

/** Milliseconds between two looks. */
const LOOK = 3000;

type Seen = { readonly at: 'digits'; readonly given: Digits } | { readonly at: 'person'; readonly person: Person | null; readonly adults: readonly string[] };
type State = { readonly at: 'loading' } | { readonly at: 'failed'; readonly why: Why } | Seen;

/** Undefined: nobody holds this device yet. No person: an adult who has not ended the first visit, whom the service does not show. */
async function whose(late?: AbortSignal): Promise<Answer<Seen | undefined>> {
  const me = await calls.me(late);
  if (!me.ok && me.why === 'no') return { ok: true, value: { at: 'person', person: null, adults: [] }, isClosed: false };
  if (!me.ok) return me.why === 'nobody' ? { ok: true, value: undefined, isClosed: false } : me;
  const adults = me.value.kind === 'child' ? await calls.adults(late) : null;
  return { ok: true, isClosed: me.isClosed, value: { at: 'person', person: me.value, adults: adults?.ok ? adults.value : [] } };
}

/** Digits only for a device that nobody holds: new ones take the place of those of before. */
const digitsOrOwner = (isRestart: boolean): Promise<Answer<Seen>> => inTime(async (late) => {
  if (isRestart) {
    const left = await calls.leave(late);
    if (!left.ok && left.why !== 'nobody') return left;
  }
  const owner = await whose(late);
  if (!owner.ok) return owner;
  if (owner.value) return { ...owner, value: owner.value };
  const given = await calls.showDigits(late);
  return given.ok ? { ...given, value: { at: 'digits', given: given.value } } : given;
});

/** A child reads this: one sentence for every failure, whether the service has answered or not. */
const Failed = ({ why }: { why: 'closed' | 'away' | null }) => <Trouble why={why} words={{ away: texts.noNewDigits }} />;

export function Device() {
  const [state, setState] = useState<State>({ at: 'loading' });
  const [isOver, setOver] = useState(false);
  const [isAway, setAway] = useState(false);
  const here = useRef(true);
  const isBusy = useRef(false);

  const start = async (isRestart = false) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setState({ at: 'loading' });
    const answer = await digitsOrOwner(isRestart);
    isBusy.current = false;
    if (!here.current) return;
    setOver(false);
    setAway(false);
    setState(answer.ok ? answer.value : { at: 'failed', why: answer.why });
  };
  useEffect(() => {
    void start();
    return () => { here.current = false; };
  }, []);

  const until = state.at === 'digits' ? state.given.until : 0;
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(() => setOver(true), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);
  useLook(async () => {
    const answer = await inTime(whose);
    if (!here.current || isBusy.current) return;
    setAway(!answer.ok);
    if (answer.ok && answer.value) setState(answer.value);
  }, LOOK, state.at === 'digits');

  if (state.at === 'loading') return <Page key="loading" title={texts.device}><p role="status">{texts.wait}</p></Page>;
  if (state.at === 'failed') {
    return (
      <Page key="failed" title={texts.device}>
        <Failed why={state.why === 'closed' ? 'closed' : 'away'} />
        <Main icon="again" onClick={() => void start()}>{texts.retry}</Main>
      </Page>
    );
  }
  if (state.at === 'person') {
    const { person, adults } = state;
    if (person?.kind !== 'child') return <Page key="adult" title={texts.device}><p>{texts.ofAdult}</p></Page>;
    return (
      <Page key="person" title={texts.itIs(nameOf(person))}>
        {adults.length > 0 && <p>{texts.adults(adults.join(', '))}</p>}
        <p>{texts.notThem}</p>
        <Sure icon="again" question={texts.notTheirs(nameOf(person))} yes={texts.newDigits} isBusy={false} onYes={() => void start(true)}>{texts.newDigits}</Sure>
      </Page>
    );
  }
  return (
    <Page key="digits" title={texts.device}>
      {isOver ? <p role="status">{texts.over}</p> : <><p>{texts.showThem}</p><Shown digits={state.given.digits} /><p>{texts.until(hourOf(until))} {texts.firstAdult}</p></>}
      <Failed why={isAway ? 'away' : null} />
      {isOver ? <Main icon="again" onClick={() => void start()}>{texts.newDigits}</Main> : <Chip icon="again" onClick={() => void start()}>{texts.newDigits}</Chip>}
    </Page>
  );
}
