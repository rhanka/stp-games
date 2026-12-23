import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameInstance, GameMeta, GameModule, Rect } from '../core/contract';
import { createTutorial, type Tutorial } from '../core/tutorial';
import { inputKind, rulesFor } from '../core/words';
import { Button, Message } from './components';
import { GameCanvas } from './GameCanvas';
import { Icon } from './theme/Icon';
import { groundOf } from './theme/painted';
import { placeOf } from './theme/places';

interface HelpActions {
  playLabel: string;
  onPlay(): void;
  onLeave(): void;
}

/** Explains a game: its tutorial, in the `view` and with the `part` of the player, or its rules when it has none. Escape or one button leaves it. */
export function HowToPlay({ module, view, part, ...actions }: HelpActions & { module: GameModule; view: string | undefined; part?: string }) {
  const { meta } = module;
  const { onLeave } = actions;
  const [tutorial] = useState(() => createTutorial(module, view, part));
  useEffect(() => () => tutorial?.stop(), [tutorial]);

  const leave = useRef(onLeave);
  leave.current = onLeave;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Escape' || event.repeat) return;
      event.preventDefault();
      leave.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!tutorial || tutorial.session.state.value.phase === 'failed') return <RulesScreen meta={meta} {...actions} />;
  return <TutorialScreen meta={meta} tutorial={tutorial} {...actions} />;
}

function RulesScreen({ meta, playLabel, onPlay, onLeave }: HelpActions & { meta: GameMeta }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <main class="page">
      <h1 ref={title} tabIndex={-1}>{meta.title} : comment jouer</h1>
      <ol class="rules rules-only">{rulesFor(meta.rules).map((rule) => <li key={rule}>{rule}</li>)}</ol>
      <div class="actions">
        <Button tone="primary" onClick={onPlay}>{playLabel}</Button>
        <Button onClick={onLeave}>Fermer</Button>
      </div>
    </main>
  );
}

function TutorialScreen({ meta, tutorial, playLabel, onPlay, onLeave }: HelpActions & { meta: GameMeta; tutorial: Tutorial }) {
  const { session, steps } = tutorial;
  const index = tutorial.index.value;
  const completed = tutorial.completed.value;
  const state = session.state.value;
  const blocked = session.blocked.value;
  const step = steps[index]; // undefined once finished
  const waiting = state.phase === 'playing' && !completed;

  const body = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const byButton = useRef(false);
  useEffect(() => {
    // Whoever reads with the button keeps it; a step to play, or the end, puts the focus on the game.
    if (byButton.current && step && !step.action) nextButton.current?.focus();
    else body.current?.querySelector('canvas')?.focus({ preventScroll: true });
    byButton.current = false;
  }, [index]);

  let text: string;
  if (!step) text = 'C’est tout. Place au jeu !';
  else if (blocked !== null) text = blocked;
  else if (completed) text = 'C’est bien ça !';
  else if (state.phase === 'ended') text = 'La partie est finie : refaire l’étape, ou continuer ?';
  else text = step.text;

  const position = `Étape ${index + 1} sur ${steps.length}`;
  return (
    <main class="g-theme play">
      <div class="play-ground" aria-hidden="true" style={{ '--g-picture': groundOf(`place-${placeOf(meta.id)}`) }} />
      <div class="play-body play-lesson" ref={body}>
        <header class="play-bar">
          <button type="button" class="g-round" onClick={onLeave}><Icon name="close" /><span class="visually-hidden">Fermer</span></button>
          <div class="g-capsule">
            <h1 class="g-capsule-name" style={{ '--g-letters': meta.title.length }}>{meta.title}</h1>
            {step && <p class="score">{position}</p>}
          </div>
        </header>
        <Message>
          <p class="step" role="status">
            {step && <span class="visually-hidden">{position}. </span>}
            {text}
          </p>
          {waiting && step?.keys && inputKind.value !== 'touch' && <p class="keys">{step.keys}</p>}
        </Message>
        {/* The sentence of the step takes the place of the status, which stays available to screen readers. */}
        {'game' in state && <p class="visually-hidden" role="status">{state.game.status}</p>}
        <GameCanvas meta={meta} session={session}>
          {waiting && step?.target && <Target key={index} target={step.target} view={meta.view} game={state.game} />}
        </GameCanvas>
        <div class="end-actions">
          {step ? (
            <>
              <button key="retry" type="button" class="g-chip" onClick={tutorial.retry}><Icon name="again" />Refaire</button>
              <button
                key="next"
                ref={nextButton}
                type="button"
                class="g-play"
                onClick={() => {
                  byButton.current = true;
                  tutorial.next();
                }}
              >
                {index === steps.length - 1 ? 'Terminer' : 'Suivant'}
              </button>
            </>
          ) : (
            <button key="play" type="button" class="g-play" onClick={onPlay}><Icon name="play" />{playLabel}</button>
          )}
        </div>
      </div>
    </main>
  );
}

/** In 3D the thing is seen elsewhere, and the player can change the view: the frame then follows it. */
function Target({ target, view, game }: { target: Rect; view: GameMeta['view']; game: GameInstance }) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style } = frame.current!;
    const put = (side: 'left' | 'top' | 'width' | 'height', value: number, total: number) => {
      style[side] = `${(value / total) * 100}%`;
    };
    let next = 0;
    const follow = () => {
      const { x, y, width, height } = game.target3d?.(target) ?? target;
      put('left', x, view.width);
      put('top', y, view.height);
      put('width', width, view.width);
      put('height', height, view.height);
      if (game.target3d) next = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(next);
  }, [target, view, game]);
  return <div class="target" ref={frame} aria-hidden="true" />;
}
