/** What a Combe round does not need at its first picture: 2D map, streamed rider rig, panoramas, tracks, spray, audio loops, trick scoring/HUD, far props, lessons and finish score. Kept offline with the app. */
import { createEffects, silenceAlpine, stepAlpineAudio } from './descent/effects';
import { drawMap } from './descent/map';
import { createPanorama } from './descent/panorama';
import { createSacha } from './descent/sacha';
import { formatTimeOutcome, prepareAlpine, scoreCombe } from './descent/score';
import { createTracks, drawFarProps } from './descent/tracks';
import { drawTrickBadge, evaluateTrick, formatTrickName } from './descent/tricks';

export interface AlpineLater {
  readonly createEffects: typeof createEffects;
  readonly createPanorama: typeof createPanorama;
  readonly createSacha: typeof createSacha;
  readonly createTracks: typeof createTracks;
  readonly drawFarProps: typeof drawFarProps;
  readonly drawMap: typeof drawMap;
  readonly drawTrickBadge: typeof drawTrickBadge;
  readonly evaluateTrick: typeof evaluateTrick;
  readonly formatTimeOutcome: typeof formatTimeOutcome;
  readonly formatTrickName: typeof formatTrickName;
  readonly prepareAlpine: typeof prepareAlpine;
  readonly scoreCombe: typeof scoreCombe;
  readonly silenceAlpine: typeof silenceAlpine;
  readonly stepAlpineAudio: typeof stepAlpineAudio;
}

const later: AlpineLater = {
  createEffects, createPanorama, createSacha, createTracks, drawFarProps, drawMap, drawTrickBadge,
  evaluateTrick, formatTimeOutcome, formatTrickName, prepareAlpine, scoreCombe, silenceAlpine, stepAlpineAudio,
};
(globalThis as { __alpineLater?: AlpineLater }).__alpineLater = later;
export default later;
