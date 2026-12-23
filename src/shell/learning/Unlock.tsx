import './learning.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Button } from '../components';
import { useHold } from '../hold';
import { isAnswer, makeProblem, recentErrors, waitAfter, waitLeft } from './adult';
import { GIFTS, inMinutes } from './minutes';
import { learning } from './store';
import { t } from './texts';
import { useClock } from './useClock';

/** The question for adults: a calculation, or the code they chose. */
export function Unlock({ onUnlock }: { onUnlock(): void }) {
  useHold();
  const { settings: { code }, errors, failedAt } = learning.state.value;
  const [problem, setProblem] = useState(() => makeProblem(Math.random));
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  /** What the last press of the button did, when it was not an answer. */
  const [note, setNote] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  const now = Date.now();
  const waiting = waitLeft(errors, failedAt, now) > 0;
  useClock(waiting ? 1000 : null);
  useEffect(() => learning.followClock(Date.now()));
  useEffect(() => {
    if (!waiting) setNote(''); // what is left to wait is no longer true
  }, [waiting]);

  const texts = t().adult;
  // The message gives the whole wait and does not count down: it is announced once.
  const message = note !== '' ? note : waiting ? texts.wait(waitAfter(recentErrors(errors, failedAt, now))) : tried ? texts.again : '';

  return (
    <form
      class="unlock"
      onSubmit={(event) => {
        event.preventDefault();
        field.current?.focus();
        const refuse = () => {
          const { errors, failedAt } = learning.state.peek();
          const left = waitLeft(errors, failedAt, Date.now());
          setNote(left > 0 ? texts.notYet(Math.ceil(left / 1000)) : texts.empty);
        };
        if (typed.trim() === '') {
          refuse();
          return;
        }
        const result = learning.answer(code === null ? isAnswer(typed, problem.answer) : typed.trim() === code, Date.now());
        if (result === 'wait') {
          refuse();
          return;
        }
        setNote('');
        setTyped('');
        if (result === 'open') {
          onUnlock();
          return;
        }
        setTried(true);
        setProblem(makeProblem(Math.random, problem));
      }}
    >
      {code === null && <p id={`${id}-problem`} class="problem">{texts.problem(problem.first, problem.second, problem.third, problem.add)}</p>}
      <label for={`${id}-answer`}>{code === null ? texts.answer : texts.code}</label>
      <input
        ref={field}
        id={`${id}-answer`}
        {...(code === null ? { type: 'text' } : { type: 'password' })}
        inputMode="numeric"
        autocomplete="off"
        maxLength={code === null ? 8 : 4}
        aria-describedby={code === null ? `${id}-problem` : undefined}
        value={typed}
        onInput={(event) => {
          setTyped(event.currentTarget.value);
          if (!waiting) setNote('');
        }}
      />
      <p role="status" class="unlock-status">{message}</p>
      <Button type="submit" tone="primary" aria-disabled={waiting}>{texts.submit}</Button>
    </form>
  );
}

/** Buttons for an adult who has answered. */
export function GiveMinutes({ onGiven }: { onGiven?(): void }) {
  const [news, setNews] = useState('');
  const id = useId();
  return (
    <div class="give" role="group" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t().adult.give}</h3>
      <p>{t().adult.giveHelp}</p>
      <div class="give-items">
        {GIFTS.map((minutes) => (
          <Button
            key={minutes}
            onClick={() => {
              learning.give(minutes);
              setNews(t().adult.given(inMinutes(learning.state.peek().gift)));
              onGiven?.();
            }}
          >
            {t().minutes(minutes)}
          </Button>
        ))}
      </div>
      <p role="status">{news}</p>
    </div>
  );
}
