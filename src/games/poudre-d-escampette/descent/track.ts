export type RunKind = 'combe' | 'park' | 'bosses';
export type Surface = 'groomed' | 'powder' | 'ice' | 'crust';

export type JumpKind =
  | 'roller'
  | 'windlip'
  | 'jump'
  | 'cliff'
  | 'kicker-s'
  | 'kicker-m'
  | 'kicker-l'
  | 'quarter'
  | 'halfpipe-wall'
  | 'mogul-jump';

export interface JumpPad {
  readonly id: string;
  readonly kind: JumpKind;
  readonly s: number;
  readonly xOffset: number;
  readonly halfWidth: number;
  readonly approach: number;
  readonly table: number;
  readonly landing: number;
  readonly height: number;
  readonly boost: number;
  readonly flipAllowed: boolean;
  readonly tier?: 'easy' | 'hard';
}

export type RailKind = 'rail-flat' | 'rail-kink' | 'box';

export interface RailPad {
  readonly id: string;
  readonly kind: RailKind;
  readonly sStart: number;
  readonly sEnd: number;
  readonly xOffset: number;
  readonly halfWidth: number;
  readonly height: number;
  readonly kinkAt?: number;
  readonly kinkDrop?: number;
  readonly tier: 'easy' | 'hard';
}

export interface MogulSample {
  readonly height: number;
  readonly crest: number;
  readonly trough: number;
  readonly lineOffset: number;
}

export interface MogulField {
  readonly sStart: number;
  readonly sEnd: number;
  sample(x: number, s: number): MogulSample;
}

export interface Feature {
  kind: 'tree' | 'pole' | 'rock' | 'fence' | 'gate' | 'light' | 'cliff';
  x: number;
  s: number;
  size: number;
  tone: number;
}

export interface SnowBand {
  readonly surface: Surface;
  readonly start: number;
  readonly entry: number;
  readonly end: number;
  readonly exit: number;
}

export interface Course {
  readonly kind: RunKind;
  readonly length: number;
  readonly halfWidth: number;
  readonly strip: number;
  readonly powderEdge: number;
  readonly night?: boolean;
  readonly snowBands: readonly SnowBand[];
  readonly jumps: readonly JumpPad[];
  readonly rails: readonly RailPad[];
  readonly moguls?: MogulField;
  readonly halfPipe?: { readonly sStart: number; readonly sEnd: number; readonly halfSpan: number; readonly wallHeight: number };
  centre(s: number): number;
  ground(x: number, s: number): number;
  grade(x: number, s: number, span: number, across?: boolean): number;
  snow(x: number, s: number): Surface;
  featuresAt(strip: number): readonly Feature[];
}

export function jumpZone(pad: JumpPad) {
  return {
    sMin: pad.s - pad.approach - 6,
    sMax: pad.s + pad.table + pad.landing + 8,
    xMin: pad.xOffset - pad.halfWidth - 2.2,
    xMax: pad.xOffset + pad.halfWidth + 2.2,
  };
}

export function railZone(rail: RailPad) {
  return {
    sMin: rail.sStart - 8,
    sMax: rail.sEnd + 10,
    xMin: rail.xOffset - rail.halfWidth - 2.0,
    xMax: rail.xOffset + rail.halfWidth + 2.0,
  };
}

export function contactRadius(feature: Feature): number {
  switch (feature.kind) {
    case 'tree': return feature.size * .62;
    case 'rock': return feature.size * .79;
    case 'gate': return .25;
    case 'light': return .22;
    case 'cliff': return 0;
    default: return .11;
  }
}

export const treeHeight = (tree: Feature) => (5.15 + tree.tone * 1.9) * tree.size;
