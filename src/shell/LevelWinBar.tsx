import './theme/rungWin.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Age } from '../core/ages';
import type { GameMeta, GameModule, GamepadChannel } from '../core/contract';
import { resolveOptions } from '../core/options';
import { partOf } from '../core/parts';
import type { Session } from '../core/session';
import { RoundReward } from './learning/MinutesText';
import { learning } from './learning/store';
import { closureOf } from './limits/closure';
import { NextRound } from './limits/TimeText';
import { openings } from './loading/opening';
import type { RoundRules } from './roundPolicy';
import { texts } from './roundTexts';
import { firstUnwonRung, isLevelLadder, ladderRegionOption, nextBeyondRung, nextUnwonRung, rungKey } from './rungs';
import { saved, type SavedGame } from './saved';
import { useSettle } from './settle';
import { planStart } from './startPlan';
import { Icon } from './theme/Icon';

export { isLevelLadder, firstUnwonRung };
export { LevelMap } from './LevelMap';

export function wonSet(module: GameModule, { progress = '', rungs = [] }: SavedGame) {
  return new Set([...rungs, ...(module.wonRungs?.(progress) ?? [])]);
}

export function initialLevel(module: GameModule, kept: SavedGame, age?: Age) {
  const { meta } = module;
  const path = meta.levelPaths;
  const mode = path && module.lastLevelMode?.(kept.progress ?? '');
  const base = resolveOptions(meta, path && mode ? { [path.mode]: mode } : {}, age);
  if (!isLevelLadder(meta, base)) return null;
  const resumed = kept.round && resolveOptions(meta, module.restoreRound?.(kept.round.options, kept.round.position) ?? kept.round.options, age);
  return resumed ?? firstUnwonRung(meta, base, wonSet(module, kept));
}

export function beyondLevel(module: GameModule, kept: SavedGame, options: Readonly<Record<string, string>>) {
  return isLevelLadder(module.meta, options) ? nextBeyondRung(module.meta, options, wonSet(module, kept)) : null;
}

interface LevelWinBarProps {
  module: GameModule;
  meta: GameMeta;
  session: Session;
  minutes: RoundRules['minutes'];
  label: string;
  choose(id: string, value: string): void;
  gamepads?: GamepadChannel;
}

/**
 * Shown after a won level: brief celebration on top (skippable by touch), solved board kept in sight, and a docked bar at the bottom.
 * Touches are ignored for 0.4 s (`useSettle`); keyboard and screen readers act at once. No timer advances alone.
 */
export function LevelWinBar({ module, meta, session, minutes, label, choose, gamepads }: LevelWinBarProps) {
  useSettle('rung-won');
  const panel = useRef<HTMLElement>(null);
  const [celebrating, setCelebrating] = useState(true);
  const [loading, setLoading] = useState(false);
  const [padWait, padNotice] = gamepads?.panel() || [];
  const options = session.options();
  const currentKey = rungKey(meta, options);
  const wonWithCurrent = wonSet(module, saved.of(meta.id));
  if (currentKey) wonWithCurrent.add(currentKey);
  useLayoutEffect(() => {
    panel.current?.focus();
    if (currentKey && !module.wonRungs) saved.keepRung(meta.id, currentKey);
  }, [currentKey, module]);

  const next = nextUnwonRung(meta, options, wonWithCurrent);
  const part = next ? partOf(module, next) : undefined;
  const region = ladderRegionOption(meta, options);
  const { level } = planStart(meta, options);
  useEffect(() => {
    if (part !== undefined) void openings.askPart(meta.id, part);
  }, [meta.id, part]);
  const selectNext = () => {
    if (!next || !region || !level) return;
    choose(region.id, next[region.id]);
    choose(level.id, next[level.id]);
  };
  const advance = async () => {
    if (!next || loading || padWait) return;
    if (part !== undefined && openings.part(meta.id, part).peek() !== 'open') {
      const ended = session.state.peek();
      setLoading(true);
      await openings.askPart(meta.id, part);
      if (session.state.peek() !== ended) return;
      if (openings.part(meta.id, part).peek() !== 'open') {
        leave();
        return;
      }
    }
    selectNext();
    session.start(next);
  };
  const chapterDone = (() => {
    if (!region || !level || meta.levelPaths) return null;
    const lastChoice = level.choices.at(-1)?.value;
    if (options[level.id] !== lastChoice && !(next && next[region.id] !== options[region.id])) return null;
    if (!level.choices.every((choice) => wonWithCurrent.has(`${options[region.id]}/${choice.value}`))) return null;
    return region.choices.find(({ value }) => value === options[region.id])?.label ?? null;
  })();
  const closure = closureOf(learning.state.value, meta, Date.now());
  const canAdvance = !closure && next !== null;
  const allDone = !closure && next === null;
  const names = [
    'rung-win-title',
    chapterDone && 'rung-chapter-done',
    allDone && 'rung-all-done',
    minutes.reward.value && 'rung-minutes',
  ].filter(Boolean).join(' ');
  const leave = () => {
    selectNext();
    session.stop();
  };
  const skip = () => setCelebrating(false);
  return (
    <section class="end-rung" ref={panel} tabIndex={-1} aria-labelledby={names} onPointerDown={skip}>
      <div class="rung-top">
        <div
          class={celebrating ? 'g-toast rung-win-badge rung-celebrate' : 'g-toast rung-win-badge'}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          onPointerDown={skip}
          onAnimationEnd={skip}
        >
          <Icon name="star" />
          {meta.levelPaths
            ? <h2 id="rung-win-title" aria-label={texts.rungWon(label)}>{texts.rungWon(label)}</h2>
            : <span id="rung-win-title">{texts.rungWon(label)}</span>}
        </div>
        {chapterDone && <p id="rung-chapter-done" class="rung-win-note">{texts.chapterDone(chapterDone)}</p>}
        {allDone && <p id="rung-all-done" class="rung-win-note">{texts.allLevelsWon}</p>}
        {(minutes.reward.value || closure || padNotice) && (
          <div class="rung-win-notes">
            <RoundReward id="rung-minutes" minutes={minutes} />
            <NextRound meta={meta} />
            {padNotice}
          </div>
        )}
      </div>
      <div class="rung-dock-wrap">
        <div class="rung-dock">
          {closure ? (
            <button type="button" class="g-play rung-next" onClick={leave}>
              <Icon name="next" /><span>{texts.endSession}</span>
            </button>
          ) : canAdvance ? (
            <button type="button" class="g-play rung-next" disabled={loading || padWait} onClick={advance}>
              <Icon name="next" /><span>{texts.nextLevel}</span>
            </button>
          ) : null}
          {!closure && (
            <>
              <button type="button" class={canAdvance ? 'g-chip rung-secondary' : 'g-play rung-next'} disabled={padWait} onClick={session.restart}>
                <Icon name="again" /><span>{texts.replay}</span>
              </button>
              <button type="button" class="g-chip rung-secondary" onClick={leave}>
                <Icon name="back" /><span>{texts.levels}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
