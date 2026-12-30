// Made by scripts/music/loops.mjs from the masters of the compose pipeline; do not edit by hand.
// The files are MP3 without a Xing/LAME tag, so every browser decodes the same samples: the encoder's
// lead-in and tail padding are baked into the frames and sit outside the loop. loopStart and loopEnd are
// samples in that decoded buffer, measured by the script against the master, never assumed from the encoder.
// samples is the whole decoded length, rate its sample rate, master the wav of the compose pipeline it was
// measured against, lufs the integrated loudness of the file, gain the calibration that brings the chain of
// src/audio/recorded.ts to the level of the worlds (src/audio/recorded-levels.test.ts), and fallback the world
// that plays when the file does not come. Integrity identifies the file in the offline cache.
export type RecordedId = keyof typeof RECORDED_LOOPS;

export const isRecorded = (id: string): id is RecordedId => Object.hasOwn(RECORDED_LOOPS, id);

export const RECORDED_LOOPS = {
  'ile-au-tresor': { file: 'music/ile-au-tresor.mp3', master: 'treasure-island-v2.wav', loopStart: 1105, loopEnd: 1513105, samples: 1513728, rate: 44100, lufs: -14.4, gain: 0.4316, integrity: 'sha256-OXsmUI021Rj6f63wo4HbX6UqWTmaKbYENn4aMnjqoZ0=', fallback: 'fanfare' },
  'neuf-mondes': { file: 'music/neuf-mondes.mp3', master: 'norse-myths-v2.wav', loopStart: 1105, loopEnd: 1569105, samples: 1570176, rate: 44100, lufs: -14.4, gain: 0.4359, integrity: 'sha256-IcDe7GI0yqS7QFjpK1P4iySJFF/qxUJslSCY4IiNE5w=', fallback: 'fanfare' },
  'odyssee': { file: 'music/odyssee.mp3', master: 'odyssey-v2.wav', loopStart: 1105, loopEnd: 1513105, samples: 1513728, rate: 44100, lufs: -14.5, gain: 0.4574, integrity: 'sha256-WS4jpkOAoroAmt6HSF92tEzlpF+PW3MAVDX/7jtZtAE=', fallback: 'fanfare' },
  'tour-du-monde': { file: 'music/tour-du-monde.mp3', master: 'eighty-days-v2.wav', loopStart: 1105, loopEnd: 1765105, samples: 1766016, rate: 44100, lufs: -14.5, gain: 0.4754, integrity: 'sha256-UfH4VYF6mQYIiK1RXRoQQ5DZ9d544i2Sbdyk8MuAx7w=', fallback: 'fanfare' },
  'vingt-mille-lieues': { file: 'music/vingt-mille-lieues.mp3', master: 'twenty-thousand-leagues-v2.wav', loopStart: 1105, loopEnd: 1694545, samples: 1694592, rate: 44100, lufs: -14.4, gain: 0.4512, integrity: 'sha256-v/HZpjpJEZa1cd2tdr2rq8hiZ+q8q4dyXQv1KiBA2ss=', fallback: 'fanfare' },
} as const;
