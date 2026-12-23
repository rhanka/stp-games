# The voice

An educational game can say aloud what is to be done, for a child who does not read yet. The first one is Écris, et hop !

## What the player gets

- A round started with a finger or a mouse says two short sentences. A paper shows the same words, and a touch closes it. This happens in the first three rounds of a game
  (`localStorage`, `stp-games.voice`: `{ version: 1, heard: { <game>: rounds } }`), then only with the button.
- "Écouter", in the bar of the round, 48 px, also by keyboard, says **the task of this moment**, from its beginning, as often as wanted.
- It stops at once on a pause, a hidden page, the end, the way out, a touch on the paper, and the second act on the scene: the first one may follow the explanation.
- "Voix", in the settings and in the pause, turns it off; the button of the whole sound too ([MUSIC.md](MUSIC.md)). The words are still shown. Music and effects go down to a quarter while it speaks.
- **A screen reader**: no page can know that one is there. A round started by a key, or by a click without a press (`detail` 0, as most screen readers do), shows the paper in a live
  region and does not speak. Some screen readers on a touch screen imitate a press: then both can speak, and "Voix" ends it.
- The language is that of the page (`<html lang>`): French today, English by itself once the page is in English.

## Add it to a game

1. In `src/games/<id>/voice.ts`: `export const voice = { create: createVoice, start }` and `taskOf(state)`, both `Spoken`: one or two sentences in `fr` and in `en`.
2. In `index.ts`: `voice` in the module, `task: () => taskOf(state)` in the instance. The import brings the voice (2 kB) with the game, not with the page. The game never speaks by
   itself: the shell asks, so two sentences never meet.
3. In a test, `spokenFaults(spoken, answers)` of `src/voice/check.ts`: 64 letters at most, no figures, no lone letter, no quotes, not the answer. A device says "é" or "chel" badly: never
   make it read a piece of a word. Write numbers in letters.
4. Look at the paper on a phone: it takes the place of the message, and up to 52 px of the top of the box. Nothing to touch there. On a wide screen it is at the left.

## The browsers, read on 23 December 2026

| Fact | What the code does | Source |
| --- | --- | --- |
| A voice with `localService` false is a remote service | Only `true` is used. None in the language: no sound, and the button and the paper say so | [Web Speech API](https://webaudio.github.io/web-speech-api/) (draft), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) |
| Chrome 71 and later: `not-allowed` before any gesture on the page | The first sentence is spoken inside the gesture | [Chromium](https://groups.google.com/a/chromium.org/g/blink-dev/c/WsnBm53M4Pc) |
| iOS: outside a gesture, the first `speak` does nothing and tells nothing | The same, and a time limit gives the music back | [WebKit source](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/SpeechSynthesis.cpp) |
| The list of voices can come later, with `voiceschanged` | Asked for on the page before the round; 2 s at most | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/voiceschanged_event) |
| Chrome can cut a long text after about 15 s, without an `end` | One short utterance for each sentence, and the time limit | Reported by [PhET](https://github.com/phetsims/utterance-queue/issues/60); the Chromium issue 679437 was not readable |
| On Android, `pause()` ends the sentence | Never used: `cancel()` alone | [MDN data](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechSynthesis.json) |
| The source of Chromium and of WebKit shows no stop when the page is hidden | The round is paused by the shell, which calls `cancel()`; so do the end and the way out | [Chromium source](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/speech/speech_synthesis.cc) |

Not verified on a real device: how each voice sounds, which one a Mac gives first, and whether speech on an iPhone interrupts the music, which would pause the round.
