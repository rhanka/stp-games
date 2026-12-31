import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameInstance, GameMeta, GameModule, Rect } from '../core/contract';
import { metaFor } from '../core/options';
import { createTutorial, type Tutorial } from '../core/tutorial';
import { inputKind, rulesFor } from '../core/words';
import { Button, Message } from './components';
import { lessonHeight } from './placeBoard';
import { GameCanvas } from './GameCanvas';
import { placeOf } from './look';
import { texts } from './pageTexts';
import { Icon } from './theme/Icon';
import { groundOf } from './theme/painted';

interface HelpActions {
  playLabel: string;
  onPlay(): void;
  onLeave(): void;
}

/** Explains a game: its tutorial, in the `view`, with the `part` and in the look (`skin`) of the player, or its rules when it has none. Escape or one button leaves it. */
export function HowToPlay({ module, view, part, skin, ...actions }: HelpActions & { module: GameModule; view: string | undefined; part?: string; skin?: string }) {
  const { meta } = module;
  const { onLeave } = actions;
  const [tutorial] = useState(() => createTutorial(module, view, part, skin));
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

  const activeMeta = tutorial?.meta ?? metaFor(meta, meta.parts && part !== undefined ? { [meta.parts.option]: part } : {});
  if (!tutorial || tutorial.session.state.value.phase === 'failed') return <RulesScreen meta={activeMeta} {...actions} />;
  return <TutorialScreen meta={activeMeta} tutorial={tutorial} {...actions} />;
}

function RulesScreen({ meta, playLabel, onPlay, onLeave }: HelpActions & { meta: GameMeta }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <main class="page">
      <h1 ref={title} tabIndex={-1}>{texts.howTo(meta.title)}</h1>
      <ol class="rules rules-only">{rulesFor(meta.rules).map((rule) => <li key={rule}>{rule}</li>)}</ol>
      <div class="actions">
        <Button tone="primary" onClick={onPlay}>{playLabel}</Button>
        <Button onClick={onLeave}>{texts.close}</Button>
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
  if (!step) text = texts.allDone;
  else if (blocked !== null) text = blocked;
  else if (completed) text = texts.rightStep;
  else if (state.phase === 'ended') text = texts.over;
  else text = step.text;

  const position = texts.stepOf(index + 1, steps.length);
  return (
    <main class="g-theme play">
      <div class="play-ground" aria-hidden="true" style={{ '--g-picture': groundOf(`place-${placeOf(meta)}`) }} />
      <div class="play-body play-lesson" ref={body}>
        <header class="play-bar">
          <button type="button" class="g-round" onClick={onLeave}><Icon name="close" /><span class="visually-hidden">{texts.close}</span></button>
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
          {waiting && step?.target && <Target key={index} target={step.target} meta={meta} game={state.game} />}
        </GameCanvas>
        <div class="end-actions">
          {step ? (
            <>
              <button key="retry" type="button" class="g-chip" onClick={tutorial.retry}><Icon name="again" />{texts.retry}</button>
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
                {index === steps.length - 1 ? texts.finish : texts.next}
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

/** In 3D the thing is seen elsewhere, and the player can change the view: the frame then follows it. So does it on a screen held flat, whose box has another shape. */
function Target({ target, meta, game }: { target: Rect; meta: GameMeta; game: GameInstance }) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style, parentElement } = frame.current!;
    const { view, wide } = meta;
    const put = (side: 'left' | 'top' | 'width' | 'height', value: number, total: number) => {
      style[side] = `${(value / total) * 100}%`;
    };
    const wideBox = (across: number, room: number) => {
      const height = lessonHeight(wide!, room);
      return { width: (height * across) / room, height };
    };
    const uprightBox = (across: number, room: number) => ({ width: meta.upright!.width, height: (meta.upright!.width * room) / across });
    let next = 0;
    const follow = () => {
      const { x, y, width, height } = game.target3d?.(target) ?? target;
      const box = wide && parentElement?.closest('.stage-wide') ? wideBox(parentElement.clientWidth, parentElement.clientHeight)
        : meta.upright && parentElement?.closest('.stage-upright') ? uprightBox(parentElement.clientWidth, parentElement.clientHeight) : view;
      put('left', x, box.width);
      put('top', y, box.height);
      put('width', width, box.width);
      put('height', height, box.height);
      if (game.target3d || wide || meta.upright) next = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(next);
  }, [target, meta, game]);
  return <div class="target" ref={frame} aria-hidden="true" />;
}
