// `join` and `family`: an adult comes in, ends a first visit, then looks after the family. The service alone says how far they are.
import { useEffect, useRef, useState } from 'preact/hooks';
import { calls, type Answer, type Family, inTime, type Why } from './calls';
import { FamilyPages } from './Family';
import { FirstVisit } from './FirstVisit';
import { Main, Page, Trouble } from './parts';
import { texts } from './texts';

/** Back in the page of the family, which then opens one of these screens. */
const SIGN_IN = `/auth/login?return_to=${encodeURIComponent('/#/famille')}`;
/** Kept by this tab until the return from Google: a refusal then has words of its own. It says nothing of anybody. */
const LEFT_KEY = 'stp-games.signing-in';
const noteLeaving = () => {
  try {
    sessionStorage.setItem(LEFT_KEY, '1');
  } catch {
    // Without storage, the page asks the service at each visit whether somebody has just signed in.
  }
};
/** Null: nothing can be kept, so nobody knows. A refusal then has the words of a return: they hold for a first visit too, and the others do not for a return. */
function isReturning(): boolean | null {
  try {
    const isBack = sessionStorage.getItem(LEFT_KEY) !== null;
    sessionStorage.removeItem(LEFT_KEY);
    return isBack;
  } catch {
    return null;
  }
}

/** One sentence, and the way to Google. It is not an error: a slow phone, or an older sign-in. `advice`: for whoever comes for the first time, what to choose on the page that follows. */
const SignIn = ({ title, sentence, advice }: { title: string; sentence: string; advice?: string }) => (
  <Page key={sentence} title={title}>
    <p>{sentence}</p>
    {advice && <p>{advice}</p>}
    <a class="g-play" href={SIGN_IN} onClick={noteLeaving}>{advice ? texts.withGoogle : texts.signIn}</a>
  </Page>
);

type State =
  | { readonly at: 'loading' }
  | { readonly at: 'failed'; readonly why: Why }
  /** `over`: what has just ended for this device, such as a sign-out. */
  | { readonly at: 'nobody'; readonly sentence: string }
  | { readonly at: 'child' }
  /** The family is gone. Nothing is offered: a second try would be refused. */
  | { readonly at: 'gone'; readonly sentence: string }
  | { readonly at: 'family'; readonly family: Family; readonly isClosed: boolean; readonly why: Why | null };

/** Comes in if somebody has just signed in, then reads the family. The first of two calls can say 401 to somebody who is in already: the second one tells. */
const comeIn = (isEntry: boolean): Promise<Answer<Family>> => inTime(async (late) => {
  const entry = isEntry ? await calls.enter(late) : null;
  const family = await calls.family(late);
  return entry && !entry.ok && entry.why !== 'nobody' && !family.ok ? entry : family;
});

/** What the family pages ask of this one. */
export interface Around {
  /** Who answers for the games: a name, or the usual words. Shown as text, as it is. */
  readonly inCharge: string;
  /**
   * Reads the family again. What is on the screen stays when that fails. `act` can call it as it is: `ms` is what is left of the wait.
   * `ifNobody`: what to say when nobody holds this device any more.
   */
  look(_?: unknown, ms?: number, ifNobody?: string): Promise<void>;
  /** Nobody holds this device any more. */
  leave(sentence: string): void;
  erased(sentence: string): void;
}

export function Account({ screen, hasPasskey, inCharge }: { screen: 'join' | 'family'; hasPasskey: boolean; inCharge: string }) {
  const [state, setState] = useState<State>({ at: 'loading' });
  const [isBack] = useState(isReturning);
  const here = useRef(true);
  /** One entry at a time: a sign-in serves once. */
  const isComing = useRef(false);
  /** What was asked before counts no more. */
  const asked = useRef(0);
  const title = screen === 'join' ? texts.join : texts.family;

  const start = async () => {
    if (isComing.current) return;
    isComing.current = true;
    setState({ at: 'loading' });
    const answer = await comeIn(screen === 'join' || isBack !== false);
    isComing.current = false;
    if (!here.current) return;
    if (answer.ok) setState({ at: 'family', family: answer.value, isClosed: answer.isClosed, why: null });
    else if (answer.why === 'nobody') setState({ at: 'nobody', sentence: screen === 'join' && isBack === false ? texts.first : texts.why.nobody });
    else if (answer.why === 'no') setState({ at: 'child' });
    else setState({ at: 'failed', why: answer.why === 'closed' ? 'closed' : 'away' });
  };
  useEffect(() => {
    void start();
    return () => { here.current = false; };
  }, []);

  const around: Around = {
    inCharge: inCharge.trim() || texts.inCharge,
    async look(_, ms, ifNobody = texts.why.nobody) {
      const own = ++asked.current;
      const answer = await inTime(calls.family, ms);
      if (!here.current || own !== asked.current) return;
      if (answer.ok) setState({ at: 'family', family: answer.value, isClosed: answer.isClosed, why: null });
      else if (answer.why === 'nobody') setState({ at: 'nobody', sentence: ifNobody });
      else setState((before) => (before.at === 'family' ? { ...before, why: answer.why === 'closed' ? 'closed' : 'away' } : before));
    },
    leave(sentence) {
      asked.current++;
      setState({ at: 'nobody', sentence });
    },
    erased(sentence) {
      asked.current++;
      setState({ at: 'gone', sentence });
    },
  };

  if (state.at === 'loading') return <Page key="loading" title={title}><p role="status">{texts.wait}</p></Page>;
  if (state.at === 'failed') return <Page key="failed" title={title}><Trouble why={state.why} /><Main icon="again" onClick={() => void start()}>{texts.retry}</Main></Page>;
  if (state.at === 'nobody') return <SignIn title={title} sentence={state.sentence} advice={state.sentence === texts.first ? texts.choose[hasPasskey ? 'passkey' : 'google'] : undefined} />;
  if (state.at === 'child') return <Page key="child" title={title}><p>{texts.notAdult}</p></Page>;
  if (state.at === 'gone') return <Page key="gone" title={title}><p role="status">{state.sentence}</p></Page>;
  const { isClosed, why } = state;
  // After an incident, the sentence above the agreements to give again is for the page of the family alone.
  const family = screen === 'join' ? { ...state.family, again: false } : state.family;
  return family.ready ? <FamilyPages family={family} isClosed={isClosed} why={why} around={around} /> : <FirstVisit family={family} isClosed={isClosed} why={why} around={around} />;
}
