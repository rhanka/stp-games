import './learning.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { language } from '../../core/i18n';
import { slot } from '../../core/storage';
import { licencePages } from '../../pwa/licences';
import { CONTACT_EMAIL, privacyPages } from '../../pwa/privacy';
import type { GameCard } from '../catalogue/card';
import { Button } from '../components';
import { purchaseEnabled } from '../flipperPurchase';
import { useHold } from '../hold';
import { LanguageChoice } from '../LanguageChoice';
import { LimitsPage } from '../limits/LimitsPage';
import { LimitsPanel } from '../limits/LimitsPanel';
import { texts as pageTexts } from '../pageTexts';
import { homeHref, switchViewClick } from '../router';
import { solo } from '../solo';
import { texts as startTexts } from '../startTexts';
import { CHOICES, inMinutes, isCode, onDay, REAL_ROUND, type Amount, type Settings } from './minutes';
import { forgetAnswer, wasAnswered } from './openSettings';
import { learning } from './store';
import { t } from './texts';
import { GiveMinutes, Unlock } from './Unlock';

/** The settings, behind the question for adults. Leaving the page closes them. `waited`: this page replaces the one that waits for its script. */
export function ParentsPage({ games, waited = false }: { games: readonly GameCard[]; waited?: boolean }) {
  useHold();
  const [open, setOpen] = useState(wasAnswered);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    forgetAnswer();
    // The link that could have the focus is gone. The settings, once open, place their own.
    if (waited && !open) title.current?.focus();
  }, []);
  /** The page to adjust the limits takes the place of the settings: the question is not asked again on the way back. */
  const [view, setView] = useState<'settings' | 'adjust' | 'back'>('settings');
  const texts = t().settings;
  // The privacy policy stays reachable in the settings of an app of one game, once it can give a
  // contact. The ordinary site links it nowhere, with or without a contact.
  const alone = solo.value;
  const privacy = alone !== null && CONTACT_EMAIL.trim() ? privacyPages[language] : null;
  const licences = licencePages[language];
  const licencesHref = `./${licences.file}${alone !== null ? `?app=${alone}` : ''}`;
  if (open && view === 'adjust') return <LimitsPage games={alone === null ? games : games.filter(({ meta }) => meta.id === alone)} onBack={() => setView('back')} />;
  return (
    <main class="page parents">
      <p><a class="back" href={homeHref()} onClick={switchViewClick}>{alone === null ? startTexts.back : pageTexts.backToGame}</a></p>
      <h1 ref={title} tabIndex={-1}>{texts.title}</h1>
      <LanguageChoice />
      <p class="lead">{texts.intro}</p>
      {slot ? <p role="status">{texts.deviceSpace}</p> : open ? <SettingsPanel back={view === 'back'} onAdjust={() => setView('adjust')} /> : (
        <>
          <h2>{texts.question}</h2>
          <Unlock onUnlock={() => setOpen(true)} />
          {learning.state.value.settings.code !== null && <p class="help">{texts.forgotten}</p>}
        </>
      )}
      <h2>{texts.limits}</h2>
      <ul class="rules">{texts.limitsText.map((text) => <li key={text}>{text}</li>)}</ul>
      <p class="parents-link"><a href={licencesHref}>{licences.label}</a></p>
      {privacy && <p class="parents-link"><a href={`./${privacy.file}#app-${alone}`}>{privacy.label}</a></p>}
    </main>
  );
}

/** `back` is true on the way back from the page to adjust the limits. */
function SettingsPanel({ back, onAdjust }: { back: boolean; onAdjust(): void }) {
  const state = onDay(learning.state.value, Date.now());
  const { settings } = state;
  const texts = t().settings;
  const [news, setNews] = useState('');
  const id = useId();
  const first = useRef<HTMLInputElement>(null);
  // The question that had the focus is gone.
  useEffect(() => {
    if (!back) first.current?.focus();
  }, []);

  const save = (part: Partial<Settings>) => {
    learning.set(part);
    setNews(texts.saved);
  };

  return (
    <>
      {!learning.kept.value && <p class="notice" role="alert">{texts.notKept}</p>}
      <h2>{texts.mode}</h2>
      <p>{texts.modeIntro}</p>
      <label class="switch">
        <input ref={first} type="checkbox" checked={settings.on} onChange={(event) => save({ on: event.currentTarget.checked })} />
        {texts.on}
      </label>
      <div class="amounts">
        {(Object.keys(CHOICES) as Amount[]).map((name) => (
          <div key={name}>
            <label for={`${id}-${name}`}>{texts.amounts[name]}</label>
            <select id={`${id}-${name}`} value={settings[name]} onChange={(event) => save({ [name]: Number(event.currentTarget.value) })}>
              {CHOICES[name].map((choice) => <option key={choice} value={choice}>{choice}</option>)}
            </select>
          </div>
        ))}
      </div>
      <p>{texts.earning(REAL_ROUND.active, REAL_ROUND.acted)}</p>
      <p>{texts.unchecked}</p>
      <p class="saved" role="status">{news}</p>

      <LimitsPanel back={back} onAdjust={onAdjust} />

      <h2>{texts.now}</h2>
      <ul class="rules">
        <li>{texts.balance(inMinutes(state.balance))}</li>
        <li>{texts.gift(inMinutes(state.gift))}</li>
        <li>{texts.used(inMinutes(state.used), settings.perDay)}</li>
      </ul>
      <GiveMinutes />

      {(import.meta.env.VITE_FLIPPER_PLAY_BILLING !== '1' || !purchaseEnabled || settings.code !== null) && <>
        <h2>{texts.unlock}</h2>
        <CodeChoice code={settings.code} />
      </>}

      <p class="erase help">{texts.eraseHelp}</p>
      <p>
        <Button
          onClick={() => {
            learning.erase();
            setNews(texts.erased);
            first.current?.focus();
          }}
        >
          {texts.erase}
        </Button>
      </p>
    </>
  );
}

function CodeChoice({ code }: { code: string | null }) {
  const texts = t().settings;
  const [typed, setTyped] = useState('');
  const [news, setNews] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const choose = (next: string | null) => {
    learning.set({ code: next });
    setTyped('');
    setNews(texts.saved);
    field.current?.focus();
  };
  return (
    <form
      class="unlock"
      onSubmit={(event) => {
        event.preventDefault();
        if (isCode(typed)) {
          choose(typed);
        } else {
          setNews(texts.badCode);
          field.current?.focus();
        }
      }}
    >
      <p>{code === null ? texts.usesProblem : texts.usesCode}</p>
      <label for={`${id}-code`}>{texts.newCode}</label>
      <input
        ref={field}
        id={`${id}-code`}
        inputMode="numeric"
        autocomplete="off"
        maxLength={4}
        aria-describedby={`${id}-help`}
        value={typed}
        onInput={(event) => setTyped(event.currentTarget.value)}
      />
      <p id={`${id}-help`} class="help">{texts.codeHelp}</p>
      <div class="give-items">
        <Button type="submit">{texts.setCode}</Button>
        {code !== null && <Button onClick={() => choose(null)}>{texts.dropCode}</Button>}
      </div>
      <p role="status" class="unlock-status">{news}</p>
    </form>
  );
}
