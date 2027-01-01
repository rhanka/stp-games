import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { GameMeta } from '../core/contract';
import type { Session } from '../core/session';
import { rulesFor } from '../core/words';
import { MinutesLeft } from './learning/MinutesText';
import { isHeardIn, worldOf } from './look';
import type { RoundRules } from './roundPolicy';
import { texts } from './roundTexts';
import { saved } from './saved';
import { useSettle } from './settle';
import { SoundChoice } from './sound/SoundControls';
import { Icon, Pawn } from './theme/Icon';
import { hasRecordedVoice, imageControls } from './loadRest';

interface PausePanelProps {
  meta: GameMeta;
  session: Session;
  minutes: RoundRules['minutes'];
  /** The game speaks. */
  voice?: boolean;
  disabled?: boolean;
  children?: ComponentChildren;
  onHelp(): void;
}

/** A sheet at the foot of the screen, over the round that waits in the dark. */
export function PausePanel({ meta, session, minutes, voice = false, disabled, children, onHelp }: PausePanelProps) {
  useSettle('pause');
  const blocked = session.blocked.value;
  const panel = useRef<HTMLElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const ImageSetting = imageControls.value?.ImageSetting;
  // With the panel, not after its picture: a player who already goes through the buttons with Tab would be sent back to the first one.
  useLayoutEffect(() => ((!disabled && first.current) || panel.current)?.focus(), [blocked]);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (disabled && (!panel.current?.contains(active) || active?.getAttribute('disabled') != null)) panel.current?.focus();
  }, [disabled]);
  const restart = () => {
    if (!meta.transientRound) saved.forgetRound(meta.id);
    session.restart();
  };
  return (
    <>
      <div class="g-veil" />
      <section class="g-sheet" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <Pawn size="m" face="sleep" />
        <div class="g-panel">
          <h2 id="pause-title">{texts.pause}</h2>
          {blocked === null
            ? <button ref={first} type="button" class="g-play" disabled={disabled} onClick={session.resume}><Icon name="play" />{texts.resume}</button>
            : <p class="notice" role="alert">{blocked}</p>}
          {children}
          {minutes.limited.value && <MinutesLeft />}
          {isHeardIn(meta) && <SoundChoice hideLegend music={worldOf(meta) !== undefined} voice={voice} recordings={hasRecordedVoice(meta.id)} />}
          {session.scene && ImageSetting && <ImageSetting game={meta.id} />}
          <button type="button" class="g-slab" disabled={disabled} onClick={restart}><Icon name="again" />{texts.restart}</button>
          <button type="button" class="g-slab" onClick={onHelp}><Icon name="help" />{texts.rules}</button>
          <button type="button" class="g-slab" onClick={session.stop}><Icon name="leave" />{texts.quit}</button>
          <details>
            <summary class="g-slab"><Icon name="rules" />{texts.ruleList}</summary>
            <ul class="rules">{rulesFor(meta.rules).map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </details>
        </div>
      </section>
    </>
  );
}
