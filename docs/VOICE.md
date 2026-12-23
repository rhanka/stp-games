# The voice

An educational game can say aloud what is to be done, for a child who does not read yet. The first one is Écris, et hop !

## What the player gets

- A round started with a finger or a mouse says two short sentences. A paper shows the same words, and a touch closes it. This happens in the first three rounds of a game
  (`localStorage`, `stp-games.voice`: `{ version: 1, heard: { <game>: rounds } }`), then only with the button.
- "Écouter", in the bar of the round, 48 px, also by keyboard, says **the task of this moment**, from its beginning, as often as wanted.
- It stops at once on a pause, a hidden page, the end, the way out, a touch on the paper, and the second act on the scene: the first one may follow the explanation. A touch on the bubble of Écris, et hop ! is an act like another.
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
4. Look at the paper on a phone: it takes the place of the message, and up to 52 px of the top of the box. Nothing to touch there. On a wide screen it is at the left, and
   narrower on a phone held sideways: see `.g-paper` in `src/shell/theme/round.css`.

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

## The voice and the music on an iPhone

The site takes a sound that the system takes away for a call, and pauses the round. The speech of the device may do the same to the page that speaks. The rule, in `src/shell/sound/sound.ts`:

- **While our voice speaks, and for 2 s after its end** (`AFTER_VOICE`), a sound taken away does not pause the round. The music is only silent.
- The music comes back when the system starts the context again. The site also asks for it at the end of the voice and 2 s later, and at every touch.
- **At the end of these 2 s**, if the context is still `interrupted`, or `navigator.audioSession.state` says so, something else has the sound: the round is paused, as for any call. A context
  that is only `suspended` waits for a touch, without a pause: nothing says that somebody else has the sound.
- Without our voice, or later, nothing changes: the pause comes at once. A page that is hidden, or a pause by the player, also acts at once, during the voice too.
- The price: a call during our voice pauses the round only after it. A voice that never tells its end is stopped by its time limit, 14 s at most for a sentence.

What the official pages say, read on 23 December 2026:

| Fact | Source |
| --- | --- |
| "On Safari, speechSynthesis.speak invocations interrupt other active media": videos are paused on iOS 14.1. The reporter had not tried Web Audio. Open from November 2020 to November 2026 | [WebKit bug 218815](https://bugs.webkit.org/show_bug.cgi?id=218815) |
| Its correction, of 7 November 2026, for iOS: "Speak on a separate, mixable audio session so speech doesn't interrupt media capture or playback" | [WebKit 326042@main](https://commits.webkit.org/326042@main), [source](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/cocoa/PlatformSpeechSynthesizerCocoa.mm) |
| A context that ran before an interruption runs again after it, by itself, and fires `statechange` | [Web Audio 1.1, 2.7](https://www.w3.org/TR/webaudio-1.1/) (draft) |
| A context can stay `interrupted` on iPhones and iPads: a report still open | [WebKit bug 273511](https://bugs.webkit.org/show_bug.cgi?id=273511) |
| `ambient` is "mixable with other types of audio"; an interrupted session "can resume when it will get uninterrupted". Nothing on speech | [Audio Session](https://w3c.github.io/audio-session/) (draft) |
| Nothing on the other sounds of the page | [Web Speech API](https://webaudio.github.io/web-speech-api/) (draft) |

Unknown: the first version of iOS with this correction; whether the older ones interrupt a context of Web Audio, and an `ambient` one; how long after the voice the system gives the sound back.
The 2 s are a choice, not a measure. If a context stays `interrupted` after our voice, as in bug 273511, the round is still paused, 2 s after the voice.

Not verified on a real device: all of the above, how each voice sounds, and which one a Mac gives first.
