// The first visit of an adult, and the one after a forgotten code: the number that the owner has to accept, what is kept, a nickname, then the parent's code. One page for each.
import { useState } from 'preact/hooks';
import type { Around } from './Account';
import { calls, type Family, isEasy, type Why } from './calls';
import { Chip, DigitField, drawNickname, Form, isTaken, Main, NicknameChoice, Page, Row, Shown, Sure, Tick, Trouble, useAct } from './parts';
import { texts } from './texts';

interface VisitProps { family: Family; isClosed: boolean; why: Why | null; around: Around }

/** Signs this device out. */
export function Leave({ around }: { around: Around }) {
  const { isBusy, why, act } = useAct();
  return (
    <>
      <Sure icon="leave" question={texts.leaveSure} yes={texts.leave} isBusy={isBusy} onYes={() => void act(calls.leave, () => around.leave(texts.left), (cause) => { if (cause === 'nobody') around.leave(texts.left); })}>{texts.leave}</Sure>
      <Trouble why={why} />
    </>
  );
}

/** The whole number at one press, to be sent, and how long it stays the same. */
export function OwnNumber({ number }: { number: string }) {
  const [news, setNews] = useState('');
  const copy = () => Promise.resolve().then(() => navigator.clipboard.writeText(number)).then(() => setNews(texts.copied), () => setNews(texts.notCopied));
  return (
    <>
      <Shown digits={number} />
      <Row><Chip onClick={() => void copy()}>{texts.copy}</Chip><p role="status" class="g-people-news">{news}</p></Row>
      <p>{texts.numberStays}</p>
    </>
  );
}

export function FirstVisit({ family, isClosed, why, around }: VisitProps) {
  return family.invited ? <Steps family={family} isClosed={isClosed} why={why} around={around} /> : <Waiting family={family} isClosed={isClosed} why={why} around={around} />;
}

/** No way to sign out here: whoever leaves before the end of the first visit loses their number. */
function Waiting({ family, isClosed, why, around }: VisitProps) {
  const [isBusy, setBusy] = useState(false);
  const [hasLooked, setLooked] = useState(false);
  const look = async () => {
    if (isBusy) return;
    setBusy(true);
    await around.look();
    setBusy(false);
    setLooked(true);
  };
  return (
    <Page key="waiting" title={texts.number}>
      <Trouble why={why ?? (isClosed ? 'closed' : null)} />
      <p>{texts.sendNumber(around.inCharge)}</p>
      <OwnNumber number={family.number} />
      <Main icon="again" isBusy={isBusy} onClick={() => void look()}>{texts.look}</Main>
      <p role="status" class="g-people-news">{hasLooked && !isBusy && !why ? texts.notYet : ''}</p>
    </Page>
  );
}

function Steps({ family, isClosed, why, around }: VisitProps) {
  const [step, setStep] = useState<'kept' | 'nickname' | 'code'>('kept');
  const [hasRead, setRead] = useState(false);
  const [isAsked, setAsked] = useState(false);
  // After a forgotten code, the family has its nicknames already.
  const [nickname, setNickname] = useState(() => family.people.find(({ kind }) => kind === 'adult')?.nickname ?? drawNickname([]));
  const taken = family.people.filter(({ kind }) => kind === 'child').map((child) => child.nickname);

  if (step === 'kept') {
    return (
      <Page key="kept" title={texts.kept}>
        <ul class="g-people-list">{texts.keeps.map((line) => <li key={line}>{line}</li>)}</ul>
        <p>{texts.answers(around.inCharge)}</p>
        <Form onSend={() => { if (hasRead) setStep('nickname'); else setAsked(true); }}>
          <Tick label={texts.read} isOn={hasRead} onChange={setRead} />
          <p role="alert" class="g-people-news">{isAsked && !hasRead ? texts.tick : ''}</p>
          <Main>{texts.next}</Main>
        </Form>
      </Page>
    );
  }
  if (step === 'nickname') {
    return (
      <Page key="nickname" title={texts.nickname}>
        <p>{texts.nicknameSeen}</p>
        <Form onSend={() => { if (!isTaken(nickname, taken)) setStep('code'); }}>
          <NicknameChoice value={nickname} onValue={setNickname} taken={taken} />
          <Row><Main>{texts.next}</Main><Chip icon="back" onClick={() => setStep('kept')}>{texts.back}</Chip></Row>
        </Form>
      </Page>
    );
  }
  return <NewCode key="code" before={why ?? (isClosed ? 'closed' : null)} around={around} onBack={() => setStep('nickname')} onSend={(code) => calls.begin(nickname, code)} />;
}

function NewCode({ before, around, onBack, onSend }: { before: Why | null; around: Around; onBack(): void; onSend(code: string): ReturnType<typeof calls.begin> }) {
  const [code, setCode] = useState('');
  const [same, setSame] = useState('');
  const [fault, setFault] = useState('');
  const { isBusy, why, act } = useAct();
  const send = () => {
    const found = code.length < 4 || same.length < 4 ? texts.missing : isEasy(code) ? texts.easy : code === same ? '' : texts.different;
    setFault(found);
    // A refusal can be the end of an invitation, or an answer that was lost: the family tells.
    if (!found) void act(() => onSend(code), around.look, around.look);
  };
  return (
    <Page title={texts.newCode}>
      <p>{texts.codeUse}</p>
      <Form onSend={send}>
        <DigitField label={texts.chooseCode} note={texts.codeRule} length={4} value={code} onValue={setCode} isSecret />
        <DigitField label={texts.sameCode} length={4} value={same} onValue={setSame} isSecret />
        {fault ? <p role="alert" class="g-people-news">{fault}</p> : <Trouble why={why ?? before} />}
        <Row><Main isBusy={isBusy}>{texts.finish}</Main><Chip icon="back" onClick={onBack}>{texts.back}</Chip></Row>
      </Form>
    </Page>
  );
}
