// `family`: what waits for an answer, then each person of the family, with one page for each act. Whatever opens something asks the parent's code. Stopping never does.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Pawn } from '../shell/theme/Icon';
import type { Around } from './Account';
import { type Answer, calls, type Digits, type Family, type Friend, type Member, type Person, type Why } from './calls';
import { Leave, OwnNumber } from './FirstVisit';
import { type Acting, Chip, DigitField, drawNickname, Form, hourOf, isTaken, Main, nameOf, NicknameChoice, Page, Row, Shown, Sure, Tick, Trouble, useAct, useLook } from './parts';
import { texts } from './texts';

/** Milliseconds between two looks, on the pages where another adult is waited for. */
const LOOK = 4000;

type View =
  | { readonly at: 'list' | 'child' | 'forgot' }
  | { readonly at: 'person' | 'open' | 'friend' | 'give' | 'type' | 'erase'; readonly id: string }
  /** What stands between a person of this family and another one. */
  | { readonly at: 'answer' | 'inside'; readonly id: string; readonly other: string }
  | { readonly at: 'done'; readonly sentence: string };
const LIST: View = { at: 'list' };
/** What a family that the owner has closed cannot do: the service would refuse it without a reason, and the list says why. */
const OPENS: readonly View['at'][] = ['child', 'open', 'friend', 'give', 'type', 'inside'];

interface FamilyProps { family: Family; isClosed: boolean; why: Why | null; around: Around }
interface PageProps extends FamilyProps { go(view: View): void }
interface OwnProps extends PageProps { own: Member }

const kindOf = ({ kind }: Person) => texts.kind[kind];
/** Several buttons of a page have the same word: a screen reader says about whom each one is. */
const labelOf = (word: string, one: Person, other: Person) => `${word}, ${nameOf(one)}, ${nameOf(other)}`;

/** The agreements to give again. Two people of this family are there once, and nobody who is halfway: `friends` has them. */
export function toGiveAgain({ people }: Family): { own: Member; other: Person; isInside: boolean }[] {
  const seen = new Set<string>();
  return people.flatMap((own) => own.withdrawn.flatMap((other) => {
    const pair = [own.id, other.id].sort().join(' ');
    if (seen.has(pair) || own.friends.some(({ id }) => id === other.id)) return [];
    seen.add(pair);
    return [{ own, other, isInside: people.some(({ id }) => id === other.id) }];
  }));
}

export function FamilyPages(props: FamilyProps) {
  const [asked, setView] = useState<View>(LIST);
  const { family, around } = props;
  const view = !family.invited && OPENS.includes(asked.at) ? LIST : asked;
  const all: PageProps = { ...props, go: setView };
  useLook(around.look, LOOK, view.at === 'list' || view.at === 'give' || view.at === 'answer');

  if (view.at === 'child') return <AddChild key="child" {...all} />;
  if (view.at === 'forgot') return <Forgot key="forgot" {...all} />;
  if (view.at === 'done') return <Done key={view.sentence} go={setView} sentence={view.sentence} />;
  const own = 'id' in view ? family.people.find(({ id }) => id === view.id) : undefined;
  // The answer to an erasure was lost, and the person is gone: what the service still has to do is not known here.
  if (view.at === 'erase' && !own) return <Done key="erased" go={setView} sentence={texts.erasedLater} />;
  if (view.at === 'list' || !own) return <List key="list" {...all} />;
  switch (view.at) {
    case 'open': return <OpenDevice key="open" {...all} own={own} />;
    case 'friend': return <AddFriend key="friend" {...all} own={own} />;
    case 'give': return <Give key="give" {...all} own={own} />;
    case 'type': return <Type key="type" {...all} own={own} />;
    case 'answer': return <AnswerPage key="answer" {...all} own={own} other={view.other} />;
    case 'inside': return <Inside key="inside" {...all} own={own} other={view.other} />;
    case 'erase': return <Erase key="erase" {...all} own={own} />;
    default: return <PersonPage key="person" {...all} own={own} />;
  }
}

const Back = ({ go, view = LIST }: { go(view: View): void; view?: View }) => <Chip icon="back" onClick={() => go(view)}>{view === LIST ? texts.family : texts.back}</Chip>;

const Done = ({ go, sentence }: { go(view: View): void; sentence: string }) => (
  <Page title={texts.family}>
    <p role="status">{sentence}</p>
    <Main onClick={() => go(LIST)}>{texts.family}</Main>
  </Page>
);

/** What holds for the whole family, on the pages without a form. */
const News = ({ family, isClosed, why }: Pick<FamilyProps, 'family' | 'isClosed' | 'why'>) => (
  <>
    <Trouble why={why ?? (isClosed ? 'closed' : null)} />
    {family.locked && <p class="g-people-note">{texts.locked}</p>}
  </>
);

const ClosedFamily = ({ family, around }: Pick<FamilyProps, 'family' | 'around'>) => <><p>{texts.closedFamily(around.inCharge)}</p><OwnNumber number={family.number} /></>;

function List({ family, isClosed, why, around, go }: PageProps) {
  const waits = family.people.flatMap((own) => own.friends.filter(({ state }) => state !== 'yes').map((friend) => ({ own, friend })));
  const again = toGiveAgain(family);
  const wishes = family.invited ? family.people.flatMap((own) => own.wishes.map((wish) => ({ own, wish }))) : [];
  const toChild = () => go({ at: 'child' });
  return (
    <Page title={texts.family}>
      <News family={family} isClosed={isClosed} why={why} />
      {why && <Chip icon="again" onClick={() => void around.look()}>{texts.retry}</Chip>}
      {!family.invited && <ClosedFamily family={family} around={around} />}
      {family.again && <p class="g-people-note">{texts.again}</p>}
      {waits.length + again.length + wishes.length > 0 && (
        <>
          <h2>{texts.toAnswer}</h2>
          <ul class="g-people-asks">
            {waits.map(({ own, friend }) => {
              const says = friend.state === 'confirm';
              const word = says && family.invited ? texts.answer : texts.see;
              return (
                <li key={`${own.id} ${friend.id}`}>
                  <p>{says ? texts.saysYes(nameOf(own), nameOf(friend), kindOf(friend)) : texts.waitsFor(nameOf(own), nameOf(friend))}</p>
                  <Chip label={labelOf(word, own, friend)} onClick={() => go({ at: 'answer', id: own.id, other: friend.id })}>{word}</Chip>
                </li>
              );
            })}
            {again.map(({ own, other, isInside }) => (
              <Again key={`${own.id} ${other.id}`} own={own} other={other} mayAgree={family.invited} around={around} onYes={() => go(isInside ? { at: 'inside', id: own.id, other: other.id } : { at: 'friend', id: own.id })} />
            ))}
            {wishes.map(({ own, wish }) => (
              <li key={`${own.id} ${wish}`}>
                <p>{texts.wishes(nameOf(own), wish)}</p>
                <Chip label={`${texts.answer}, ${nameOf(own)}, ${wish}`} onClick={() => go({ at: 'friend', id: own.id })}>{texts.answer}</Chip>
              </li>
            ))}
          </ul>
        </>
      )}
      <ul class="g-people-slabs">
        {family.people.map((own) => (
          <li key={own.id}>
            <button type="button" class="g-slab" onClick={() => go({ at: 'person', id: own.id })}>
              <Pawn size={own.kind === 'adult' ? 'l' : 's'} />
              <span><strong>{nameOf(own)}</strong><small>{own.kind === 'adult' ? texts.you : kindOf(own)}, {texts.devices(own.devices)}</small></span>
              <Icon name="next" />
            </button>
          </li>
        ))}
      </ul>
      {family.invited && (family.people.length > 1 ? <Chip icon="add" onClick={toChild}>{texts.addChild}</Chip> : <Main icon="add" onClick={toChild}>{texts.addChild}</Main>)}
      <Row>
        <Chip icon="help" onClick={() => go({ at: 'forgot' })}>{texts.forgot}</Chip>
        <Leave around={around} />
      </Row>
    </Page>
  );
}

/** The page never agrees by itself, and says nothing of what was agreed before: the base can be older than a no. */
function Again({ own, other, mayAgree, around, onYes }: { own: Member; other: Person; mayAgree: boolean; around: Around; onYes(): void }) {
  const { isBusy, why, act } = useAct();
  return (
    <li>
      <p>{texts.againWith(nameOf(own), nameOf(other), kindOf(other))}</p>
      <Row>
        {mayAgree && <Chip label={labelOf(texts.yes, own, other)} onClick={onYes}>{texts.yes}</Chip>}
        <Chip label={labelOf(texts.no, own, other)} isBusy={isBusy} onClick={() => void act(() => calls.refuse(own.id, other.id), around.look, around.look)}>{isBusy ? texts.wait : texts.no}</Chip>
      </Row>
      <NotStopped why={why} />
    </li>
  );
}

/** A no that is refused was said already: the family, read again, shows it. */
const NotStopped = ({ why }: { why: Why | null }) => why && why !== 'no' && <Trouble why={why} />;

function PersonPage({ family, isClosed, why, around, go, own }: OwnProps) {
  const isAdult = own.kind === 'adult';
  const detach = useAct();
  const friends = own.friends.filter(({ state }) => state === 'yes');
  const words = isAdult ? { friends: texts.yourFriends, detach: texts.detachYours, sure: texts.detachYoursSure, erase: texts.eraseAll } : { friends: texts.friends, detach: texts.detach, sure: texts.detachSure, erase: texts.erase };
  return (
    <Page title={nameOf(own)}>
      <p>{isAdult ? texts.you : kindOf(own)}, {texts.devices(own.devices)}</p>
      <News family={family} isClosed={isClosed} why={why} />
      {family.invited && !isAdult && <Main icon="add" onClick={() => go({ at: 'open', id: own.id })}>{texts.openDevice}</Main>}
      {family.invited && <Chip icon="add" onClick={() => go({ at: 'friend', id: own.id })}>{texts.addFriend}</Chip>}
      {friends.length > 0 && (
        <>
          <h2>{words.friends}</h2>
          <ul class="g-people-asks">{friends.map((friend) => <FriendLine key={friend.id} own={own} friend={friend} isInside={family.people.some(({ id }) => id === friend.id)} around={around} />)}</ul>
        </>
      )}
      {own.devices > 0 && (
        <Sure icon="leave" question={words.sure} yes={words.detach} isBusy={detach.isBusy} onYes={() => void detach.act(() => calls.detach(own.id), (_, left) => (isAdult ? around.leave(texts.left) : around.look(_, left)), around.look)}>{words.detach}</Sure>
      )}
      <NotStopped why={detach.why} />
      <Row>
        <Chip icon="close" onClick={() => go({ at: 'erase', id: own.id })}>{words.erase}</Chip>
        <Back go={go} />
      </Row>
    </Page>
  );
}

function FriendLine({ own, friend, isInside, around }: { own: Member; friend: Friend; isInside: boolean; around: Around }) {
  const { isBusy, why, act } = useAct();
  const name = nameOf(friend);
  return (
    <li>
      <p><strong>{name}</strong>, {isInside ? texts.ofYours : kindOf(friend)}</p>
      <Sure label={texts.removeWho(name)} question={texts.removeSure(name)} yes={texts.remove} isBusy={isBusy} onYes={() => void act(() => calls.refuse(own.id, friend.id), around.look, around.look)}>{texts.remove}</Sure>
      <NotStopped why={why} />
    </li>
  );
}

/** Under a form: what is missing, or what the service has answered. A lock comes first, since every code is then refused. */
function Said({ family, isClosed, fault, why, words }: { family: Family; isClosed: boolean; fault: string; why: Why | null; words?: Partial<Record<Why, string>> }) {
  if (fault || family.locked) return <p role="alert" class="g-people-news">{fault || texts.locked}</p>;
  return <Trouble why={why ?? (isClosed ? 'closed' : null)} words={words} />;
}

interface CodeFormProps<T> extends Pick<PageProps, 'family' | 'isClosed' | 'around'> {
  /** Digits to type before the code. */
  first?: { label: string; length: number; note?: string };
  /** What is wrong before anything is sent. Empty: the page says it already. */
  check?(): string | null;
  ask(digits: string, code: string): Promise<Answer<T>>;
  then(value: T, left: number): unknown;
  words?: Partial<Record<Why, string>>;
  yes: string;
  /** The act of this form, when the page has another one that must not go with it. */
  acting?: Acting;
  isShut?: boolean;
  children?: ComponentChildren;
  beside: ComponentChildren;
}
/** Whatever opens something asks the parent's code. What is typed stays there after a failure. */
function CodeForm<T>({ family, isClosed, around, first, check, ask, then, words, yes, acting, isShut, children, beside }: CodeFormProps<T>) {
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [fault, setFault] = useState('');
  const own = useAct();
  const { isBusy, why, act } = acting ?? own;
  const send = () => {
    const found = check?.() ?? (code.length < 4 || digits.length < (first?.length ?? 0) ? texts.missing : null);
    setFault(found ?? '');
    // After a failure the family tells the rest: a lock, or an answer that was lost.
    if (found === null) void act(() => ask(digits, code), then, around.look);
  };
  return (
    <Form onSend={send}>
      {children}
      {first && <DigitField {...first} value={digits} onValue={setDigits} />}
      <DigitField label={texts.code} length={4} value={code} onValue={setCode} isSecret />
      <Said family={family} isClosed={isClosed} fault={fault} why={why} words={words} />
      <Row><Main isBusy={isBusy} isShut={isShut}>{yes}</Main>{beside}</Row>
    </Form>
  );
}

function AddChild({ go, ...all }: PageProps) {
  const taken = all.family.people.map(({ nickname }) => nickname);
  const [nickname, setNickname] = useState(() => drawNickname(taken));
  const [isGuardian, setGuardian] = useState(false);
  return (
    <Page title={texts.childNickname}>
      <CodeForm
        {...all}
        check={() => (isTaken(nickname, taken) ? '' : isGuardian ? null : texts.tick)}
        ask={(_, code) => calls.addChild(nickname, code)}
        then={async (id, left) => {
          await all.around.look(id, left);
          go({ at: 'open', id });
        }}
        yes={texts.add}
        beside={<Back go={go} />}
      >
        <NicknameChoice value={nickname} onValue={setNickname} taken={taken} />
        <Tick label={texts.guardian} isOn={isGuardian} onChange={setGuardian} />
      </CodeForm>
    </Page>
  );
}

function OpenDevice({ go, own, ...all }: OwnProps) {
  return (
    <Page title={texts.openFor(nameOf(own))}>
      <p>{texts.openHow} <strong>{texts.openCare}</strong></p>
      <CodeForm
        {...all}
        first={{ label: texts.sixDigits, length: 6 }}
        ask={(digits, code) => calls.attach(own.id, digits, code)}
        then={async (_, left) => {
          await all.around.look(_, left);
          go({ at: 'done', sentence: texts.opened(nameOf(own)) });
        }}
        words={{ no: texts.notOpened }}
        yes={texts.open}
        beside={<Back go={go} view={{ at: 'person', id: own.id }} />}
      />
    </Page>
  );
}

const AddFriend = ({ go, own }: OwnProps) => (
  <Page title={texts.friendOf(nameOf(own))}>
    <p>{texts.friendHow}</p>
    <Row>
      <Chip icon="sound" onClick={() => go({ at: 'give', id: own.id })}>{texts.iRead}</Chip>
      <Chip icon="check" onClick={() => go({ at: 'type', id: own.id })}>{texts.iType}</Chip>
    </Row>
    <Back go={go} />
  </Page>
);

/** Six digits to read aloud. They open nothing: the yes of this adult comes after, once the other one has typed them. */
function Give({ family, isClosed, why, go, own }: OwnProps) {
  const [given, setGiven] = useState<Digits | null>(null);
  const giving = useAct();
  const ask = () => void giving.act(() => calls.giveDigits(own.id), setGiven);
  useEffect(ask, []);
  const said = own.friends.filter(({ state }) => state === 'confirm');
  const isOver = given !== null && given.until <= Date.now(); // the looks at the family draw this page again
  return (
    <Page title={texts.readThem}>
      {given && !isOver && <><p>{texts.readTo}</p><Shown digits={given.digits} /><p>{texts.until(hourOf(given.until))}</p></>}
      {isOver && <p role="status">{texts.over}</p>}
      <News family={family} isClosed={isClosed} why={giving.why ?? why} />
      {said.map((friend) => (
        <div key={friend.id} role="status" class="g-people-sure">
          <p>{texts.saysYes(nameOf(own), nameOf(friend), kindOf(friend))}</p>
          <Main onClick={() => go({ at: 'answer', id: own.id, other: friend.id })}>{texts.answer}</Main>
        </div>
      ))}
      {said.length === 0 && given && !isOver && <p role="status">{texts.waiting}</p>}
      {(isOver || !given) && <Main icon="again" isBusy={giving.isBusy} onClick={ask}>{texts.newDigits}</Main>}
      <Back go={go} />
    </Page>
  );
}

const Type = ({ go, own, ...all }: OwnProps) => (
  <Page title={texts.typeThem}>
    <CodeForm
      {...all}
      first={{ label: texts.sixDigits, length: 6 }}
      ask={(digits, code) => calls.accept(own.id, digits, code)}
      then={async ({ id }, left) => {
        await all.around.look(id, left);
        go({ at: 'answer', id: own.id, other: id });
      }}
      words={{ no: texts.notAccepted, later: texts.yesLater }}
      yes={texts.sayYes}
      beside={<Back go={go} view={{ at: 'friend', id: own.id }} />}
    />
  </Page>
);

/** Between two adults: who the other person is, before any yes, then the two digits, to type or to read. It follows what the service says of these two. */
function AnswerPage({ family, isClosed, why, around, go, own, other }: OwnProps & { other: string }) {
  // One guard for both: a yes and a no that go together would leave the choice to the order in which they arrive.
  const guard = useRef(false);
  const agreeing = useAct(guard);
  const refusing = useAct(guard);
  const friend = own.friends.find(({ id }) => id === other);
  if (!friend) {
    return (
      <Page key="gone" title={texts.friendOf(nameOf(own))}>
        {why ? <Trouble why={why} /> : family.invited ? <p role="status">{texts.notAgreed}</p> : <ClosedFamily family={family} around={around} />}
        {!why && family.invited && <Main onClick={() => go({ at: 'friend', id: own.id })}>{texts.restart}</Main>}
        <Back go={go} />
      </Page>
    );
  }
  const name = nameOf(friend);
  if (friend.state === 'yes') return <Page key="yes" title={texts.agreed(nameOf(own), name)}><Main onClick={() => go(LIST)}>{texts.family}</Main></Page>;
  const sayNo = (
    <Chip
      icon="close"
      isBusy={refusing.isBusy || agreeing.isBusy}
      onClick={() => void refusing.act(() => calls.refuse(own.id, other), async (_, left) => {
        await around.look(_, left);
        go(LIST);
      }, around.look)}
    >
      {refusing.isBusy ? texts.wait : texts.sayNo}
    </Chip>
  );
  const isRead = friend.state === 'read';
  const title = texts.with(nameOf(own), name, kindOf(friend));
  if (!family.invited) return <Page key="closed" title={title}><ClosedFamily family={family} around={around} />{sayNo}<NotStopped why={refusing.why ?? why} /><Back go={go} /></Page>;
  return (
    <Page key={friend.state} title={title}>
      {isRead ? (
        <>
          <p>{texts.readBack}</p>
          {friend.back !== null && <Shown digits={String(friend.back)} />}
          <p role="status">{texts.waiting}</p>
          <Trouble why={why ?? (isClosed ? 'closed' : null)} />
          {sayNo}
        </>
      ) : (
        <CodeForm
          family={family}
          isClosed={isClosed}
          around={around}
          first={{ label: texts.backDigits, note: texts.noDigits, length: 2 }}
          ask={(digits, code) => calls.confirm(own.id, other, Number(digits), code)}
          then={around.look}
          words={{ later: texts.yesLater }}
          yes={texts.sayYes}
          acting={agreeing}
          isShut={refusing.isBusy}
          beside={sayNo}
        />
      )}
      <NotStopped why={refusing.why} />
      <Back go={go} />
    </Page>
  );
}

function Inside({ go, own, other, ...all }: OwnProps & { other: string }) {
  const second = all.family.people.find(({ id }) => id === other);
  const name = second ? nameOf(second) : texts.unnamed;
  return (
    <Page title={texts.with(nameOf(own), name, texts.ofYours)}>
      <p>{texts.againInside}</p>
      <CodeForm
        {...all}
        ask={(_, code) => calls.agreeInside(own.id, other, code)}
        then={async (_, left) => {
          await all.around.look(_, left);
          go({ at: 'done', sentence: texts.agreed(nameOf(own), name) });
        }}
        words={{ later: texts.yesLater }}
        yes={texts.sayYes}
        beside={<Back go={go} />}
      />
    </Page>
  );
}

/** Asked twice, even with the code. After a 202 nothing more is offered: the person is gone, and a second try would be refused. */
function Erase({ family, around, go, own }: OwnProps) {
  const isAll = own.kind === 'adult';
  const [code, setCode] = useState('');
  const [fault, setFault] = useState('');
  const [isAsked, setAsked] = useState(false);
  const { isBusy, why, act } = useAct();
  const erase = () => void act(() => calls.erase(own.id, code), (when) => {
    const sentence = when === 'now' ? texts.erased : texts.erasedLater;
    if (isAll) return around.erased(sentence);
    go({ at: 'done', sentence });
    return around.look();
  }, (cause) => {
    if (cause === 'no') setAsked(false);
    // Without an answer, or when the store was late, nobody knows yet whether the family is gone.
    return around.look(cause, undefined, isAll && (cause === 'away' || cause === 'later') ? texts.eraseUnknown : undefined);
  });
  const title = isAll ? texts.eraseAll : texts.eraseWho(nameOf(own));
  if (isAsked) {
    return (
      <Page key="sure" title={title}>
        <p>{texts.eraseSure}</p>
        <p role="status" class="g-people-news">{isBusy ? texts.erasing : ''}</p>
        <Trouble why={why} />
        <Row><Main isBusy={isBusy} onClick={erase}>{texts.eraseYes}</Main>{!isBusy && <Chip onClick={() => setAsked(false)}>{texts.cancel}</Chip>}</Row>
      </Page>
    );
  }
  return (
    <Page key="code" title={title}>
      <p>{isAll ? texts.eraseAllWhat : texts.eraseWhat}</p>
      <Form
        onSend={() => {
          setFault(code.length < 4 ? texts.missing : '');
          setAsked(code.length === 4);
        }}
      >
        <DigitField label={texts.code} length={4} value={code} onValue={setCode} isSecret />
        <Said family={family} isClosed={false} fault={fault} why={why === 'no' ? why : null} />
        <Row><Main>{texts.erase}</Main><Back go={go} view={{ at: 'person', id: own.id }} /></Row>
      </Form>
    </Page>
  );
}

function Forgot({ isClosed, around, go }: PageProps) {
  const { isBusy, why, act } = useAct();
  return (
    <Page title={texts.forgot}>
      <p>{texts.forgotWhat(around.inCharge)}</p>
      <Trouble why={why ?? (isClosed ? 'closed' : null)} />
      <Row><Main isBusy={isBusy} onClick={() => void act(calls.forget, () => around.leave(texts.forgotten), around.look)}>{texts.forgotYes}</Main><Back go={go} /></Row>
    </Page>
  );
}
