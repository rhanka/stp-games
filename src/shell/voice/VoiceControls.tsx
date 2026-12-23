import type { Voice } from '../../voice/voice';
import { Icon } from '../theme/Icon';

/** Says the task of this moment again. Always there in a game that speaks. */
export function ListenButton({ voice }: { voice: Voice }) {
  const why = voice.why.value;
  return (
    <button
      type="button"
      class="g-round g-listen"
      lang={voice.lang}
      onClick={(event) => {
        voice.listen();
        // A finger leaves the keys to the game. A key stays on the button, to hear it once more.
        if (event.detail > 0) event.currentTarget.blur();
      }}
    >
      <Icon name={why ? 'mute' : 'voice'} /><span class="visually-hidden">{voice.texts.listen}{why && `. ${why}`}</span>
    </button>
  );
}

/** The words of the voice, in the place of the message. Read out by a screen reader only when the voice says nothing. */
export function VoicePaper({ voice }: { voice: Voice }) {
  const sentences = voice.paper.value;
  const why = voice.why.value;
  return (
    <div class="g-told" lang={voice.lang} aria-live={voice.silent.value ? 'polite' : 'off'}>
      {sentences && (
        <button type="button" class="g-paper" onClick={voice.close}>
          {sentences.map((sentence) => <span key={sentence}>{sentence} </span>)}
          {why && <small>{why} </small>}
          <span class="visually-hidden">{voice.texts.close}</span>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}
