import { BoatModel, cloth, dark, ivory, metal, varnish, wood, type Station } from './boat-model';
import type { Vec3 } from '../../gl3d/types';
import type { Vessel } from './boat-looks';

const hero: readonly Station[] = [
  [-0.90,0.22,0.14,0.24,-0.06,0.3], [-0.73,0.29,0.22,0.22,-0.08,0.35],
  [-0.55,0.34,0.28,0.20,-0.10,0.4], [-0.05,0.37,0.32,0.19,-0.12,0.4],
  [0.45,0.29,0.23,0.22,-0.10,0.2], [0.80,0.11,0.06,0.27,-0.07,0], [0.92,0.01,0.01,0.30,-0.03,0],
];

function catboat() {
  const b = new BoatModel('hero', hero);
  b.foredeck(0.29);
  b.deck(-0.90,-0.63,0.9,s => s[3]+0.005,wood);
  for (const side of [-1,1]) {
    b.spar(varnish,[-0.63,0.224,side*0.20],[-0.29,0.212,side*0.28],0.032);
    b.spar(varnish,[-0.29,0.212,side*0.28],[0.29,0.231,side*0.213],0.032);
    b.box(wood,-0.38,0.145,side*0.229,0.43,0.037,0.088);
  }
  b.spar(metal,[-0.89,0.249,0],[-0.52,0.21,0.045],0.026);
  b.spar(varnish,[0.62,0.254,0],[0.996,0.305,0],0.047);
  b.box(metal,0.58,0.268,0,0.105,0.024,0.038);
  const tack: Vec3 = [0.254,0.29,0], throat: Vec3 = [0.19,0.595,-0.038];
  const clew: Vec3 = [-0.76,0.30,0.222], peak: Vec3 = [-0.30,0.693,0.088];
  b.spar(wood,[0.28,0.18,0.012],[0.175,0.735,-0.055],0.042,true);
  b.spar(wood,clew,tack,0.034);
  b.spar(wood,peak,throat,0.028);
  b.rig(cloth, [
    [tack,[0.01,0.281,0.075],[-0.39,0.28,0.181],clew],
    [[0.231,0.416,-0.016],[-0.015,0.438,0.085],[-0.33,0.467,0.178],[-0.565,0.475,0.166]],
    [[0.211,0.526,-0.026],[0.016,0.548,0.071],[-0.254,0.577,0.156],[-0.43,0.595,0.13]],
    [throat,[0.04,0.627,0.001],[-0.13,0.659,0.046],peak],
  ]);
  b.rig(metal, [[[0.175,0.739,-0.053],[0.065,0.724,-0.018],[-0.13,0.726,0.079]], [[0.181,0.687,-0.046],[0.03,0.695,0.03],[-0.13,0.726,0.079]]]);
  return b;
}

const models = {
  hero: catboat,
} satisfies Partial<Record<Vessel, () => BoatModel>>;
const cache = new Map<Vessel, BoatModel>();

export function vesselModel(kind: keyof typeof models): BoatModel {
  let model = cache.get(kind);
  if (!model) {
    model = models[kind]();
    cache.set(kind, model);
  }
  return model;
}
