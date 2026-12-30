import { hex } from '../../gl/color';
import { BoatModel, cloth, dark, ivory, metal, varnish, window, wood, type Finish, type Station } from './boat-model';
import type { Vec3 } from '../../gl3d/types';
import { PLAISANCE, type BoatLook, type Vessel } from './boat-looks';

const hero: readonly Station[] = [
  [-0.90,0.22,0.14,0.24,-0.06,0.3], [-0.73,0.29,0.22,0.22,-0.08,0.35],
  [-0.55,0.34,0.28,0.20,-0.10,0.4], [-0.05,0.37,0.32,0.19,-0.12,0.4],
  [0.45,0.29,0.23,0.22,-0.10,0.2], [0.80,0.11,0.06,0.27,-0.07,0], [0.92,0.01,0.01,0.30,-0.03,0],
];

function catboat(look: BoatLook) {
  const b = new BoatModel('hero', hero, look);
  b.deck(-0.90,0.92,0.77,s => s[3]-0.003,ivory,2);
  b.star(dark,0.56,0.249,0.09);
  for (const side of [-1,1]) {
    b.spar(varnish,[-0.63,0.224,side*0.20],[-0.29,0.212,side*0.28],0.032);
    b.spar(varnish,[-0.29,0.212,side*0.28],[0.29,0.231,side*0.213],0.032);
  }
  b.spar(metal,[-0.89,0.249,0],[-0.52,0.21,0.045],0.026);
  b.spar(varnish,[0.62,0.254,0],[0.95,0.305,0],0.045);
  b.box(metal,0.58,0.268,0,0.105,0.024,0.038);
  const tack: Vec3 = [0.254,0.28,-0.04], throat: Vec3 = [0.19,0.60,0.16];
  const clew: Vec3 = [-0.80,0.29,0.13], peak: Vec3 = [-0.43,0.69,0.31];
  b.spar(wood,[0.28,0.18,-0.08],[0.165,0.73,0.244],0.042,true);
  b.spar(wood,clew,tack,0.034);
  b.spar(wood,peak,throat,0.028);
  b.rig(cloth, [
    [tack,[-0.04,0.275,0.047],[-0.43,0.279,0.122],clew],
    [[0.233,0.405,0.038],[-0.05,0.426,0.13],[-0.40,0.444,0.212],[-0.69,0.453,0.195]],
    [[0.212,0.516,0.108],[-0.026,0.541,0.184],[-0.32,0.563,0.26],[-0.56,0.58,0.255]],
    [throat,[0,0.625,0.214],[-0.22,0.656,0.276],peak],
  ]);
  b.rig(metal, [[[0.165,0.731,0.244],[-0.02,0.728,0.285],[-0.32,0.728,0.368]],
    [[0.18,0.674,0.21],[-0.06,0.686,0.317],[-0.32,0.728,0.368]]]);
  return b;
}

const sides = [-1, 1];

function thwart(b: BoatModel, x: number, width = 0.115) {
  const [, gun,, top] = b.at(x);
  b.box(wood,x,top-0.038,0,width,0.026,2*gun-0.07);
}

function paddle(b: BoatModel, side: number, blade = 0.11) {
  const tip = -0.65, z = side * 0.20;
  b.spar(wood,[tip,0.19,z],[0.59,0.22,z*0.34],0.028);
  b.box(varnish,tip+0.105,0.193,z,0.24,0.022,blade);
}

const skiff: readonly Station[] = [
  [-0.91,0.18,0.11,0.21,-0.05,0.2], [-0.70,0.254,0.19,0.19,-0.07,0.25],
  [-0.45,0.30,0.24,0.17,-0.08,0.3], [0.05,0.31,0.25,0.16,-0.09,0.3],
  [0.55,0.21,0.15,0.19,-0.07,0.1], [0.81,0.091,0.052,0.22,-0.04,0.05], [0.91,0.01,0.01,0.24,-0.02,0],
];
function rowingSkiff(look: BoatLook) {
  const b = new BoatModel('skiff', skiff, look, varnish);
  const { ribs } = look.proportions;
  const positions = ribs === 2 ? [-0.36,0.24] : [-0.68,-0.40,-0.14,0.13,0.40].slice(0,ribs);
  for (const x of positions) {
    const [, gun, water, top] = b.at(x);
    for (const s of sides) b.spar(wood,[x,0.045,s*water*0.59],[x,top-0.048,s*(gun-0.045)],0.022);
  }
  for (const x of [-0.51,-0.02,0.45]) thwart(b,x);
  for (const s of sides) {
    paddle(b,s);
    b.box(metal,-0.02,0.177,s*0.274,0.079,0.027,0.042);
  }
  return b;
}

const dinghy: readonly Station[] = [
  [-0.90,0.25,0.20,0.20,-0.05,0], [-0.40,0.33,0.28,0.18,-0.09,0],
  [0.15,0.33,0.27,0.18,-0.09,0], [0.60,0.20,0.14,0.21,-0.06,0],
  [0.81,0.08,0.041,0.227,-0.04,0], [0.91,0.01,0.01,0.24,-0.02,0],
];
function sailingDinghy(look: BoatLook) {
  const b = new BoatModel('dinghy', dinghy, look, dark);
  const blue: Finish = [hex(look.child ? 0x81bedb : 0x9bb4be), look.finish];
  b.foredeck(0.36,blue,0);
  for (const s of sides) b.spar(blue,[-0.75,0.156,s*0.187],[0.31,0.162,s*0.231],0.085);
  b.box(varnish,0.025,0.138,0,0.32,0.12,0.078);
  b.spar(varnish,[-0.89,0.205,0],[-0.55,0.214,0.04],0.037);
  b.spar(wood,[0.34,0.19,0],[0.267,0.646,0.036],0.03,true);
  b.spar(dark,[-0.60,0.284,-0.218],[0.329,0.27,0.007],0.024);
  b.rig([blue[0], 'cloth'], [
    [[0.329,0.27,0.007],[-0.125,0.27,-0.17],[-0.60,0.284,-0.218]],
    [[0.302,0.455,0.019],[0.03,0.456,-0.10],[-0.205,0.46,-0.12]],
    [[0.267,0.646,0.036],[0.267,0.646,0.036],[0.267,0.646,0.036]],
  ]);
  b.rig(dark, [[[0.326,0.292,0.005],[-0.105,0.294,-0.169],[-0.546,0.309,-0.208]],
    [[0.318,0.334,0.008],[-0.071,0.336,-0.156],[-0.451,0.35,-0.186]]]);
  return b;
}

const punt: readonly Station[] = [
  [-0.90,0.26,0.20,0.19,-0.05,1], [-0.67,0.29,0.23,0.174,-0.056,1],
  [-0.50,0.31,0.25,0.16,-0.06,1], [0,0.32,0.26,0.15,-0.06,1],
  [0.50,0.31,0.25,0.16,-0.06,1], [0.73,0.28,0.22,0.181,-0.05,1], [0.90,0.24,0.18,0.20,-0.04,1],
];
function harbourPunt(look: BoatLook) {
  const b = new BoatModel('punt', punt, look, wood);
  for (const x of [-0.44,-0.23,0.04,0.28]) b.box(wood,x,0.047,0,0.192,0.016,0.377);
  for (const x of [-0.65,0.54]) thwart(b,x,0.146);
  paddle(b,-1,0.087);
  if (look.child) b.ring(ivory,0.52,0.139,-0.11,0.09,0.034);
  b.box(dark,0.34,0.096,0.112,0.13,0.09,0.132);
  b.box(metal,0.34,0.146,0.112,0.10,0.012,0.105);
  b.spar(metal,[0.81,0.197,-0.052],[0.81,0.197,0.052],0.034,true);
  return b;
}

const launch: readonly Station[] = [
  [-0.90,0.21,0.17,0.21,-0.06,0.5], [-0.72,0.29,0.23,0.206,-0.086,0.5],
  [-0.55,0.33,0.28,0.20,-0.10,0.5], [0,0.35,0.30,0.21,-0.11,0.3],
  [0.52,0.27,0.20,0.24,-0.09,0], [0.78,0.135,0.084,0.258,-0.06,0], [0.91,0.01,0.01,0.27,-0.04,0],
];
function motorLaunch(look: BoatLook) {
  const b = new BoatModel('launch', launch, look);
  b.foredeck(0.185,wood,5);
  b.deck(-0.90,-0.68,0.94,s => s[3]+0.005,wood);
  b.box(varnish,-0.56,0.144,0,0.164,0.09,0.48);
  b.box(wood,-0.53,0.199,0,0.156,0.028,0.44);
  b.box(varnish,-0.115,0.159,0,0.343,0.18,0.255);
  b.box(wood,-0.115,0.258,0,0.332,0.025,0.242);
  const base = [[0.18,0.231,-0.251],[0.25,0.232,-0.132],[0.25,0.232,0.132],[0.18,0.231,0.251]] as const;
  const top = [[0.096,0.31,-0.24],[0.151,0.364,-0.125],[0.151,0.364,0.125],[0.096,0.31,0.24]] as const;
  b.rig(window,[base,top]);
  for (let i = 0; i < top.length; i++) b.spar(metal,base[i],top[i],0.014);
  for (let i = 1; i < top.length; i++) b.spar(metal,top[i-1],top[i],0.014);
  b.spar(metal,[-0.77,0.216,0],[-0.775,0.35,0.05],0.022);
  b.rig(ivory,[[[-0.77,0.307,0.034],[-0.834,0.282,0.107]],[[-0.775,0.35,0.051],[-0.84,0.325,0.108]]]);
  return b;
}

const canoe: readonly Station[] = [
  [-0.92,0.01,0.01,0.29,-0.02,0.5], [-0.79,0.10,0.07,0.232,-0.045,0.5],
  [-0.65,0.19,0.15,0.19,-0.07,0.5], [0,0.28,0.25,0.15,-0.08,0.6],
  [0.65,0.19,0.15,0.19,-0.07,0.5], [0.79,0.10,0.07,0.232,-0.045,0.5], [0.92,0.01,0.01,0.29,-0.02,0.5],
];
function pirogue(look: BoatLook) {
  const b = new BoatModel('canoe',canoe, look,varnish);
  b.foredeck(0.73,wood,0);
  b.deck(-0.92,-0.73,0.86,s => s[3]+0.006,wood,0);
  for (const x of [-0.45,0,0.45]) thwart(b,x,x === 0 ? 0.075 : 0.145);
  for (const x of [-0.45,0.45]) for (const z of [-0.11,-0.035,0.04,0.115]) b.box(varnish,x,0.153,z,0.115,0.008,0.014);
  for (const s of sides) {
    b.spar(wood,[-0.54*s,0.167,s*0.15],[0.62*s,0.195,-s*0.10],0.027);
    b.box(wood,-0.48*s,0.176,s*0.14,0.22,0.021,0.105);
  }
  return b;
}

const rib: readonly Station[] = [
  [-0.88,0.35,0.27,0.22,-0.07,0], [-0.30,0.36,0.28,0.22,-0.08,0],
  [0.35,0.35,0.26,0.23,-0.08,0], [0.75,0.26,0.18,0.25,-0.05,0], [0.90,0.067,0.055,0.26,-0.03,0],
];
function inflatable(look: BoatLook) {
  const b = new BoatModel('rib',rib, look,dark);
  b.sponsons(b.paint);
  for (const side of sides) {
    for (const x of [-0.65,-0.23,0.27,0.63]) {
      const [,gun,,top] = b.at(x);
      b.box(dark,x,top+0.049,side*(gun-0.054),0.026,0.025,0.108);
    }
    b.spar(ivory,[-0.65,0.286,side*0.296],[0.33,0.292,side*0.296],0.017);
  }
  b.box(ivory,-0.69,0.151,0,0.067,0.137,0.44);
  b.box(dark,-0.764,0.225,0,0.155,0.12,0.20);
  b.box(ivory,0.125,0.21,0,0.24,0.23,0.198);
  b.rig(window,[[[0.19,0.325,-0.091],[0.19,0.325,0.091]],[[0.153,0.396,-0.088],[0.153,0.396,0.088]]]);
  b.box(dark,-0.134,0.177,0,0.275,0.086,0.211);
  return b;
}

function wheelhouse(b: BoatModel, x: number, base: number, top: number, length: number, beam: number, finish = ivory, panes = 2) {
  const h = top-base;
  b.box(finish,x,(top+base)/2,0,length,h,beam);
  // Windows wrap from the helm to the sides, with a narrow painted mullion between panes.
  for (const side of sides) {
    for (let pane = 0; pane < panes; pane++) {
      const at = x + (pane - (panes-1)/2)*length/panes;
      b.box(window,at,top-h*0.34,side*(beam/2+0.003),length/panes-0.039,h*0.34,0.012);
    }
    b.box(window,x+length/2+0.003,top-h*0.34,side*beam*0.22,0.012,h*0.34,beam*0.38);
  }
  b.box(finish,x+0.021,top,0,length+0.083,0.031,beam+0.051);
  b.box(window,x+0.015,top+0.019,0,length*0.33,0.014,beam*0.34);
}

function bitt(b: BoatModel, x: number, y: number, z: number) {
  b.box(metal,x,y,z,0.071,0.049,0.036);
  b.box(metal,x,y+0.022,z,0.114,0.025,0.031);
}

const barge: readonly Station[] = [
  [-1.40,0.26,0.23,0.22,-0.10,1], [-1.05,0.36,0.34,0.20,-0.11,1],
  [0,0.37,0.35,0.19,-0.11,1], [1,0.36,0.34,0.21,-0.11,1],
  [1.32,0.24,0.20,0.24,-0.09,0.8], [1.42,0.06,0.04,0.26,-0.05,0.8],
];
function freightBarge(look: BoatLook) {
  const b = new BoatModel('barge',barge, look,wood);
  b.deck(-1.4,1.42,0.91,s => s[3]+0.003,varnish);
  b.deck(-0.69,0.96,0.79,() => 0.261,b.paint,2,0.049);
  for (const x of [-0.65,0.1,0.92]) b.box(varnish,x,0.268,0,0.044,0.112,0.58);
  wheelhouse(b,-1.001,0.216,0.457,0.447,0.405,wood);
  for (const side of sides) {
    for (const x of [-1.18,1.12]) bitt(b,x,0.249,side*0.21);
    b.spar(look.child ? metal : dark,[-0.74,0.15,side*0.354],[-0.62,0.15,side*0.354],look.child ? 0.105 : 0.083,true);
  }
  return b;
}

const trawler: readonly Station[] = [
  [-1.40,0.31,0.25,0.24,-0.11,0.3], [-1.1,0.355,0.287,0.23,-0.12,0.3],
  [-0.70,0.37,0.31,0.22,-0.13,0.3], [0.20,0.38,0.31,0.25,-0.13,0.2],
  [0.95,0.28,0.18,0.33,-0.11,0], [1.23,0.125,0.075,0.365,-0.072,0], [1.41,0.02,0.01,0.39,-0.05,0],
];
function fishingBoat(look: BoatLook) {
  const b = new BoatModel('trawler',trawler, look);
  b.deck(-1.39,0.86,0.87,() => 0.163,wood,3);
  b.foredeck(0.78,ivory,0);
  wheelhouse(b,0.403,0.17,0.508,0.577,0.407);
  b.ring(metal,0.568,0.528,0.128,0.071,0.027);
  const rigHeight = look.child ? 0.52 : 0.64;
  for (const side of sides) b.spar(wood,[-0.078,0.21,side*0.235],[0.03,rigHeight,0],0.026);
  b.spar(metal,[-0.025,rigHeight-0.003,-0.129],[0.082,rigHeight-0.003,0.129],0.025);
  b.spar(dark,[-1.17,0.247,-0.247],[-1.17,0.247,0.247],0.067,true);
  b.box(ivory,-0.52,0.222,-0.142,0.272,0.103,0.193);
  b.box(wood,-0.55,0.288,-0.142,0.23,0.039,0.164);
  b.ring(dark,-0.71,0.185,0.128,0.102,0.052);
  b.ring(varnish,-0.71,0.19,0.128,0.084,0.021);
  return b;
}

const cruiser: readonly Station[] = [
  [-1.41,0.18,0.11,0.25,-0.06,0.4], [-1.13,0.281,0.202,0.234,-0.09,0.4],
  [-0.85,0.34,0.27,0.22,-0.12,0.4], [0,0.37,0.30,0.22,-0.13,0.3],
  [0.85,0.24,0.16,0.26,-0.10,0.1], [1.14,0.135,0.077,0.28,-0.065,0.04], [1.42,0.01,0.01,0.30,-0.03,0],
];
function sailingCruiser(look: BoatLook) {
  const b = new BoatModel('cruiser_sail',cruiser, look,dark);
  b.foredeck(-0.40,wood,5);
  b.deck(-1.41,-1.13,0.91,s => s[3]+0.002,wood);
  b.deck(-1.13,-0.40,0.66,() => 0.088,wood,2);
  for (const side of sides) {
    b.spar(wood,[-1.13,0.211,side*0.165],[-0.40,0.207,side*0.22],0.109);
    b.spar(metal,[1.02,0.287,0.10*side],[1.18,0.325,0.065*side],0.018);
    for (const x of [-0.145,0.31]) b.box(window,x,0.296,side*0.207,0.106,0.044,0.015);
  }
  b.box(ivory,0.035,0.288,0,0.865,0.101,0.404);
  b.box(ivory,0.046,0.34,0,0.793,0.023,0.375);
  for (const x of [-0.22,0.303]) b.box(window,x,0.357,0,0.166,0.014,0.223);
  b.spar(metal,[-1.27,0.249,0],[-1.27,0.40,0.025],0.037);
  b.spar(metal,[1.18,0.277,0],[1.18,0.40,0.044],0.028);
  b.spar(wood,[-1.32,0.41,0.022],[1.27,0.409,0.054],0.034,true);
  b.spar(b.paint,[-0.89,0.413,0.026],[0.89,0.412,0.048],0.063);
  bitt(b,0.98,0.277,0);
  return b;
}

const river: readonly Station[] = [
  [-1.40,0.32,0.27,0.24,-0.09,0.2], [-1.15,0.35,0.296,0.236,-0.096,0.2],
  [-0.65,0.36,0.31,0.24,-0.10,0.2], [0.25,0.36,0.30,0.28,-0.10,0.1],
  [0.95,0.25,0.17,0.31,-0.08,0], [1.21,0.121,0.073,0.321,-0.057,0], [1.41,0.02,0.01,0.33,-0.04,0],
];
function riverCruiser(look: BoatLook) {
  const b = new BoatModel('river_cruiser',river, look,dark);
  b.foredeck(0.52,ivory,0);
  b.box(wood,-1.37,0.132,0,0.147,0.027,0.48);
  b.deck(-1.40,-0.51,0.76,() => 0.125,wood,3);
  b.box(ivory,-1.188,0.197,0,0.175,0.091,0.462);
  b.box(ivory,-0.923,0.195,0.178,0.436,0.089,0.107);
  wheelhouse(b,0.029,0.21,0.465,1.117,0.467,ivory,3);
  for (const side of sides) {
    const z = side*0.244;
    b.spar(metal,[0.60,0.302,z],[0.94,0.351,z*0.72],0.019);
    b.spar(metal,[-1.17,0.222,z],[-1.08,0.392,z],0.019);
    b.spar(metal,[-0.7,0.232,z],[-0.73,0.392,z],0.019);
    b.spar(metal,[-1.08,0.392,z],[-0.73,0.392,z],0.019);
  }
  b.spar(metal,[-1.08,0.392,-0.244],[-1.08,0.392,0.244],0.019);
  return b;
}

const models = {
  hero: catboat, skiff: rowingSkiff, dinghy: sailingDinghy, punt: harbourPunt, launch: motorLaunch,
  canoe: pirogue, rib: inflatable, barge: freightBarge, trawler: fishingBoat,
  cruiser_sail: sailingCruiser, river_cruiser: riverCruiser,
} satisfies Record<Vessel, (look: BoatLook) => BoatModel>;
const cache = new Map<string, BoatModel>();

export function vesselModel(kind: Vessel, look: BoatLook = PLAISANCE): BoatModel {
  const key = `${look.id}-${kind}`;
  let model = cache.get(key);
  if (!model) {
    model = models[kind](look);
    cache.set(key, model);
  }
  return model;
}
