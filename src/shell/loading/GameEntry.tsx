import './loading.css';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { stayHere } from '../../pwa/update';
import type { GameCard } from '../catalogue/card';
import { chosenAge } from '../catalogue/age';
import { GameTags } from '../catalogue/GameTags';
import { rest } from '../loadRest';
import { useSettle } from '../settle';
import { StartScene } from '../StartScene';
import { texts as startTexts } from '../startTexts';
import { useConnection, useWorkerTaking } from './connection';
import { useKeptFocus } from './keepFocus';
import { openings } from './opening';
import { Progress, Reload } from './Progress';
import { texts } from './texts';
import { useTrying } from './trying';
import { Trying } from './Waiting';

/** The page of a game: what is known of it, how far its loading is, then the game itself. */
export function GameEntry({ card, games }: { card: GameCard; games: readonly GameCard[] }) {
  const { meta } = card;
  const opening = openings.state(meta.id).value;
  const age = chosenAge.value;
  const loaded = opening.phase === 'open' ? opening.module : undefined;
  const module = useMemo(() => loaded?.metaForAge
    ? { ...loaded, meta: { ...loaded.meta, ...loaded.metaForAge(age, loaded.meta.look) } }
    : loaded, [loaded, age]);
  const asked = useRef(false);
  useEffect(() => void openings.enter(card), [card]);
  // A small game that was missing comes by itself. A large one still waits for the player.
  const { shown, trying, tried, ...tries } = useTrying(meta.id, openings.state(meta.id));
  const connection = useConnection((begun) => tries.begin(() => openings.enterAgain(card, begun)));
  const pressed = useRef(false); // the attempt under way is one that the player has asked for: no other one follows it
  useWorkerTaking(() => {
    if (!pressed.current) tries.begin(() => openings.enterAgain(card));
  });
  const { box, had } = useKeptFocus();
  asked.current ||= had && opening.phase === 'open';

  // What the button does changes under the finger: to download, then to stop. The start screen has its own guard.
  useSettle(shown === 'open' ? null : shown, true);

  // The connection can come back, and the game open, after the player has asked for a reload.
  // Before the game is drawn, so that nothing it asks for is cut.
  useLayoutEffect(() => openings.state(meta.id).subscribe(({ phase }) => {
    if (phase === 'open') stayHere();
  }), [meta.id]);

  // A game opens once the rest of the shell is there: opening.ts.
  if (module && rest.value) return <rest.value.GamePage module={module} games={games} takeFocus={asked.current} />;
  const ask = () => {
    asked.current = true;
    connection.asked();
    tries.asked();
    pressed.current = true;
    void openings.ask(card).then(() => {
      pressed.current = false;
    });
  };
  return (
    <main class="g-theme g-start">
      <StartScene meta={meta}>
        <div class="loading" ref={box} tabIndex={-1}>
          {shown === 'broken' ? <Reload message={texts.broken} onAgain={ask} /> : <Progress id={meta.id} waiting={shown === 'waiting'} trying={trying} online={connection.online} onAsk={ask} />}
          {tried && (shown === 'waiting' || shown === 'broken') && <Trying trying={trying} />}
        </div>
      </StartScene>
      <div class="g-panel g-about-game">
        <p class="g-summary">{meta.summary}</p>
        <GameTags meta={meta} />
        <h2>{startTexts.learning}</h2>
        <p>{meta.learning}</p>
      </div>
    </main>
  );
}
