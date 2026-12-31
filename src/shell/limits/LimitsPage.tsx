import '../learning/learning.css';
import './limits.css';
import { useEffect, useRef } from 'preact/hooks';
import { ENERGIES, type Energy } from '../../core/energy';
import type { CardMeta, GameCard } from '../catalogue/card';
import { energyOf } from '../catalogue/organise';
import { Button } from '../components';
import { useHold } from '../hold';
import { inMinutes } from '../learning/minutes';
import { learning } from '../learning/store';
import { t as learningTexts } from '../learning/texts';
import { Select } from '../Select';
import { solo } from '../solo';
import { chooseGame, Evening, minutesOf, NONE, useLimitSettings, valueOf } from './fields';
import { CHOICES, levelLimit, levelOf, OPTIONAL, type Amount } from './limits';
import { lastDays, playedToday } from './reports';
import { t } from './texts';

/** The value of a list for "what its level gives". */
const LEVEL = 'level';

const timeText = (seconds: number) => (seconds > 0 && seconds < 60 ? t().page.little : t().minutes(inMinutes(seconds)));

/** Every limit, each game with its time of today, and the last seven days. Only an adult who has answered comes here. */
export function LimitsPage({ games, onBack }: { games: readonly GameCard[]; onBack(): void }) {
  useHold();
  const { settings, change, news } = useLimitSettings();
  const { limits } = learning.state.value;
  const texts = t().page;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);

  const now = Date.now();
  const today = playedToday(limits, now);
  const endless = games.filter(({ meta }) => meta.endless).map(({ meta }) => meta.title).join(', ');
  const titles = new Map(games.map(({ meta }) => [meta.id, meta.title]));

  const amount = (name: Exclude<Amount, 'bed'>) => {
    const text = name === 'morning' ? t().clock : t().minutes;
    return (
      <Select
        key={name}
        label={texts.amount[name]}
        value={valueOf(settings[name])}
        // Without a longest time there is no break, and without an evening no morning.
        disabled={(name === 'rest' && settings.goVery === null && settings.goLively === null) || (name === 'morning' && settings.bed === null)}
        options={[
          ...((OPTIONAL as readonly Amount[]).includes(name) ? [[NONE, texts.none] as const] : []),
          ...CHOICES[name].map((choice) => [String(choice), text(choice)] as const),
        ]}
        onChange={(value) => change((latest) => ({ ...latest, [name]: minutesOf(value) }))}
      />
    );
  };

  const gameLine = (meta: CardMeta) => {
    const level = levelOf(settings, meta);
    const proposed = energyOf(meta);
    const own = settings.games[meta.id]?.perDay;
    return (
      <li key={meta.id}>
        <h3>{meta.title}</h3>
        <p>{texts.today(timeText(today[meta.id] ?? 0))}</p>
        <div class="amounts limits-amounts">
          <Select
            about={meta.title}
            label={texts.level}
            value={level}
            options={ENERGIES.map((energy) => [energy, energy === proposed ? texts.proposed(t().energy[energy]) : t().energy[energy]])}
            onChange={(value) => change((latest) => chooseGame(latest, meta.id, { energy: value === proposed ? undefined : value as Energy }))}
          />
          <Select
            about={meta.title}
            label={texts.perDay}
            value={own === undefined ? LEVEL : valueOf(own)}
            options={[
              [LEVEL, texts.byLevel(levelLimit(settings, level))],
              [NONE, texts.none],
              ...CHOICES.very.map((choice) => [String(choice), t().minutes(choice)] as const),
            ]}
            onChange={(value) => change((latest) => chooseGame(latest, meta.id, { perDay: value === LEVEL ? undefined : minutesOf(value) }))}
          />
        </div>
      </li>
    );
  };

  return (
    <main class="page parents">
      <p><Button onClick={onBack}>{texts.back}</Button></p>
      <h1 ref={title} tabIndex={-1}>{texts.title}</h1>
      {!learning.kept.value && <p class="notice" role="alert">{learningTexts().settings.notKept}</p>}

      <h2>{texts.amounts}</h2>
      <div class="amounts limits-amounts">{(['goVery', 'goLively', 'rest', 'very', 'lively', 'together'] as const).map(amount)}</div>
      <Evening settings={settings} change={change} />
      <div class="amounts limits-amounts">{amount('morning')}</div>
      <p class="saved" role="status">{news}</p>
      <ul class="rules">{[...texts.how, ...(endless ? [texts.endless(endless)] : [])].map((text) => <li key={text}>{text}</li>)}</ul>
      <p>{t().proposals}</p>

      <h2>{texts.games}</h2>
      <ul class="rules">{ENERGIES.map((energy) => <li key={energy}>{t().energy[energy]} : {t().about[energy]}</li>)}</ul>
      <p>{texts.gamesHelp}</p>
      <ul class="limits-games">{games.map(({ meta }) => gameLine(meta))}</ul>

      <h2>{texts.week}</h2>
      <p>{texts.weekHelp}</p>
      <table class="limits-week">
        <thead>
          <tr><th scope="col">{texts.day}</th><th scope="col">{texts.time}</th><th scope="col">{texts.most}</th></tr>
        </thead>
        <tbody>
          {lastDays(limits, now, solo.value).map(({ time, total, games: played }) => (
            <tr key={time}>
              <th scope="row">{texts.date(time)}</th>
              <td>{timeText(total)}</td>
              <td>{played.map(([id, seconds]) => `${titles.get(id) ?? id} (${timeText(seconds)})`).join(', ') || texts.nothing}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><Button onClick={onBack}>{texts.back}</Button></p>
    </main>
  );
}
