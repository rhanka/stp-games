// Web Audio guitar amp with input filtering, soft clipping and a speaker response.
const DRIVE = Float32Array.from({ length: 2049 }, (_, i) => {
  const voltage = 4 * (i / 1024 - 1);
  return voltage / Math.sqrt(1 + voltage * voltage);
});

export function connectGuitarAmp(context: BaseAudioContext, output: AudioNode) {
  const input = context.createBiquadFilter();
  input.type = 'highpass';
  input.frequency.value = 95;

  const overdrive = context.createWaveShaper();
  overdrive.curve = DRIVE;
  overdrive.oversample = '4x';

  const cabinet = context.createBiquadFilter();
  cabinet.type = 'peaking';
  cabinet.frequency.value = 1900;
  cabinet.Q.value = 1.1;
  cabinet.gain.value = 2.5;

  const speaker = context.createBiquadFilter();
  speaker.type = 'lowpass';
  speaker.frequency.value = 3900;

  input.connect(overdrive).connect(cabinet).connect(speaker).connect(output);
  return input;
}

const VIBRATO = Float32Array.from({ length: 801 }, (_, i) => {
  const seconds = i / 200;
  return 21 * Math.min(seconds / 0.35, 1) * Math.sin(2 * Math.PI * 4.8 * seconds);
});

export function guitarVibrato(detune: AudioParam, start: number) {
  detune.setValueCurveAtTime(VIBRATO, start + 0.12, 4);
}
