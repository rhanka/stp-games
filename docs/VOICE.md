# The voice

An educational game can say aloud what is to be done, for a child who does not read yet. The first one is Écris, et hop !

## What the player gets

- A round started with a finger or a mouse says two short sentences. A paper shows the same words, and a touch closes it. This happens until three rounds of a game
  were explained aloud (`localStorage`, `stp-games.voice`: `{ version: 1, heard: { <game>: rounds } }`), then only with the button. A round counts once the device tells that the first
  sentence has begun: one started by a key, without a voice or with the voice off does not.
- "Écouter", in the bar of the round, 48 px, also by keyboard, says **the task of this moment**, from its beginning, as often as wanted. Asked before the browser has given its voices, it says the task of the moment when they come, and nothing if the player has acted.
- It stops at once on a pause, a hidden page, the end, the way out, a touch on the paper, and the second act on the scene: the first one may follow the explanation. A touch on the bubble of Écris, et hop !, closed or open, is an act like another.
- "Voix", in the settings and in the pause, turns it off; the button of the whole sound too ([MUSIC.md](MUSIC.md)). The words are still shown. Music and effects go down to a quarter while it speaks.
- **A screen reader**: no page can know that one is there. A round started by a key, or by a click without a press (`detail` 0, as most screen readers do), shows the paper in a live
  region and does not speak. Some screen readers on a touch screen imitate a press: then both can speak, and "Voix" ends it.
- The language is that of the page (`language` in `src/core/i18n.ts`): English sentences are read by an English voice of the device, French ones by a French voice. A device with no voice in the
  language of the page says nothing: the paper shows the words, and says why.

## Add it to a game

1. In `src/games/<id>/voice.ts`: `export const voice = { create: createVoice, start }` and `taskOf(state)`, both `Spoken`: one or two sentences in `fr` and in `en`.
2. In `index.ts`: `voice` in the module, `task: () => taskOf(state)` in the instance. The import brings the voice (2 kB) with the game, not with the page. The game never speaks by
   itself: the shell asks, so two sentences never meet.
3. In a test, `spokenFaults(spoken, answers)` of `src/voice/check.ts`: 64 letters at most, no figures, no lone letter, no quotes, not the answer. The exception is a help that the
   game shows at that moment: in Écris, et hop !, "Écouter" names the thing once the bubble is open, if its word is in the language of the voice, and it is never said by itself. A device says "é" or "chel" badly: never
   make it read a piece of a word. Write numbers in letters. Say "choisis", not "touche": the player may have a keyboard.
4. Look at the paper on a phone: it is at the top of the stage, whatever the place of the message. Where the box leaves 208 px or more at its left, as on a tablet held flat or a phone
   held sideways, it is there, beside the game (`paperBeside` in `src/shell/placeBoard.ts`). A game with `meta.wide` has it in its left column, under its name. On a screen held upright it covers up to 54 px of the top of the box, and up to about 110 px
   in a game whose view has buttons: nothing to touch there. `src/shell/voice/paper.test.ts` computes the boxes for Écris, et hop ! from the real rules, and `e2e/voice.spec.ts` looks at
   them on a tablet. With a text at 200 % on a phone of 360 px, the paper is whole but covers the thought and the rail until it is touched.

## Recorded sentences

A sentence can be recorded ahead of time, by a machine, and served by the site. The voice of the device says all the others. The page never asks another service for a sound.

- `RECORDED`, in `src/shell/voice/speech.ts`, names the games and languages that have a list: today `ecris-et-hop` in French, and its list is still empty.
- The list is `public/voice/lists/<game>.<language>.json`: `{ "version": 1, "voices": { "<voice>": { "<sentence, letter for letter>": "<name>" } } }`. The page of the game asks for it once. A second
  voice is a second key. The first one speaks until the settings offer a choice (`wanted` in `src/voice/speech.ts`).
- The file is `public/voice/<name>.mp3`. Its name is the first 16 figures of the SHA-256 of its content. `src/shell/voice/lists.test.ts` checks the lists and the names.
- A file is asked for when its sentence is said, and plays in the Web Audio context of the game: the security policy refuses an `<audio>` element. Music goes down, a new sentence stops the one before, and a
  pause, a hidden page or the way out silences it, as for the device.
- Missing, damaged, or not there after 1.2 s (`LATE`): the device says the sentence. On an iPhone, this comes after the gesture, so a first sentence that is late can stay silent; the paper shows it.
- No install brings these files (`VOICES` in `src/pwa/packs.ts`), and the worker keeps none. Without a connection, the device speaks.
- The settings say "Voix de synthèse" under the choice of the sound, in every game that speaks.
- The sound of the page is `ambient`: an iPhone put on silent also silences a recorded sentence. Not verified on a real device.

`src/voice/speech.ts` chooses between the two and comes with the first script, which has room for it, while the rest of the shell has none; `src/voice/voice.ts` comes with each game.

## When the speech fails

Every call to the speech of the device can throw. The page then goes on as without a voice: the paper stays, the music comes back, and the round is not stopped (`attempt` in `src/voice/voice.ts`).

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
- These 2 s end with the round, its pause and the way out: the next round never gets them.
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
