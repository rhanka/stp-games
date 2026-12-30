// Made by scripts/music/loops.mjs from the masters of the compose pipeline; do not edit by hand.
// The files are MP3 without a Xing/LAME tag, so every browser decodes the same samples: the encoder's
// lead-in and tail padding are baked into the frames and sit outside the loop. loopStart and loopEnd are
// samples in that decoded buffer, measured by the script against the master, never assumed from the encoder.
// samples is the whole decoded length, rate its sample rate, master the wav of the compose pipeline it was
// measured against, lufs the integrated loudness of the file, and gain the calibration that brings the chain
// of src/audio/recorded.ts to the level of the worlds (src/audio/recorded-levels.test.ts).
export const RECORDED_LOOPS = {
  'ile-au-tresor': { file: 'music/ile-au-tresor.mp3', master: 'treasure-island-v2.wav', loopStart: 1105, loopEnd: 1513105, samples: 1513728, rate: 44100, lufs: -14.4, gain: 0.4316 },
  'neuf-mondes': { file: 'music/neuf-mondes.mp3', master: 'norse-myths-v2.wav', loopStart: 1105, loopEnd: 1569105, samples: 1570176, rate: 44100, lufs: -14.4, gain: 0.4359 },
  'odyssee': { file: 'music/odyssee.mp3', master: 'odyssey-v2.wav', loopStart: 1105, loopEnd: 1513105, samples: 1513728, rate: 44100, lufs: -14.5, gain: 0.4574 },
  'tour-du-monde': { file: 'music/tour-du-monde.mp3', master: 'eighty-days-v2.wav', loopStart: 1105, loopEnd: 1765105, samples: 1766016, rate: 44100, lufs: -14.5, gain: 0.4754 },
  'vingt-mille-lieues': { file: 'music/vingt-mille-lieues.mp3', master: 'twenty-thousand-leagues-v2.wav', loopStart: 1105, loopEnd: 1694545, samples: 1694592, rate: 44100, lufs: -14.4, gain: 0.4512 },
} as const;
