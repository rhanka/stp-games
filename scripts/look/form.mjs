// The form of a theme of the chess (src/gl3d/theme.ts). The page trusts the file: whatever is wrong in it has to be told here, by the name of its key.
import { MATERIALS } from '../../src/gl3d/materials';

const HEX = /^#[0-9a-f]{6}$/;
/** Every number of a theme has its limits: a size is never null nor negative, and nothing is as large as the board. In squares, and in radians. */
const within = (least, most) => (value) => Number.isFinite(value) && value >= least && value <= most;
const [isSpot, isSize, isTurn, isDepth, isLine] = [within(-3, 3), within(0.001, 2), within(-6.3, 6.3), within(0.001, 0.5), within(0.005, 0.1)];
/** A list with as many numbers as there are checks, each in its limits. */
const row = (...checks) => (value) => Array.isArray(value) && value.length === checks.length && value.every((one, i) => checks[i](one));
const isPlace = row(isSpot, isSpot, isSpot);
/** What comes after the shape and the colour of a part. */
const SHAPES = {
  loft: ([sides, turn, ...rows]) => Number.isInteger(sides) && within(3, 24)(sides) && isTurn(turn) && rows.length > 1 && rows.every(row(isSpot, isSpot, isSpot, isSize, isSize)),
  limb: (points) => points.length > 1 && points.every(row(isSpot, isSpot, isSpot, isSize)),
  plate: ([place, turns, depth, ...outline]) => isPlace(place) && row(isTurn, isTurn, isTurn)(turns) && isDepth(depth) && outline.length > 5 && outline.length % 2 === 0 && outline.every(isSpot),
  ball: (own) => own.length > 3 && own.length < 7 && isPlace(own.slice(0, 3)) && own.slice(3).every(isSize),
  cone: (own) => own.length > 4 && own.length < 8 && isPlace(own.slice(0, 3)) && own.slice(3, 5).every(isSize) && own.slice(5).every(isTurn),
  box: (own) => (own.length === 6 || own.length === 9) && isPlace(own.slice(0, 3)) && own.slice(3, 6).every(isSize) && own.slice(6).every(isTurn),
};
/** The least and the most of a number of the light, or one of these. */
const [SHARE, STRENGTH, FAR, WAY, NAMED] = [[0, 1], [0, 10], [0.01, 20], 'a direction: three numbers from -1 to 1, not all null', 'a name of the palette and a strength'];
const LIGHT = {
  mood: {
    key: { direction: WAY, color: NAMED, soft: SHARE }, shadow: SHARE, sky: NAMED, bounce: NAMED, rim: { direction: WAY, color: NAMED },
    window: { direction: WAY, outer: SHARE, inner: SHARE, color: NAMED }, occlusion: { radius: [0.01, 2], strength: SHARE },
    exposure: [0.1, 4], saturation: [0, 2], vignette: SHARE, shine: SHARE,
    backdrop: { top: NAMED, middle: NAMED, bottom: NAMED, horizon: SHARE, glow: { x: SHARE, y: SHARE, radius: [0.01, 2], color: NAMED } },
  },
  lamp: { at: 'three numbers from -20 to 20', color: NAMED, reach: FAR },
};
const isWay = (value) => row(within(-1, 1), within(-1, 1), within(-1, 1))(value) && value.some((one) => one !== 0);
const isFar = row(within(-20, 20), within(-20, 20), within(-20, 20));

/** Everything that is wrong, one line for each: the way to the key, then why. `object`: chess.object.json. */
export function faultsOf(theme, object) {
  const faults = [], used = new Set();
  const say = (key, why) => void faults.push(`${key}: ${why}`);
  /** Only these keys, and those of `needed` at least. */
  const keys = (key, value, needed, more = []) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return say(key, 'missing, or not a list of keys'), false;
    for (const own of Object.keys(value)) if (![...needed, ...more].includes(own)) say(`${key}.${own}`, 'unknown key');
    for (const own of needed) if (!Object.hasOwn(value, own)) say(`${key}.${own}`, 'missing');
    return true;
  };
  const palette = (key, value) => {
    if (!value || typeof value !== 'object') return say(key, 'missing');
    for (const [name, tint] of Object.entries(value)) {
      if (!keys(`${key}.${name}`, tint, ['color'], ['matter', 'glow'])) continue;
      if (!HEX.test(tint.color)) say(`${key}.${name}.color`, `${JSON.stringify(tint.color)} is not #rrggbb`);
      if ('matter' in tint && !MATERIALS.includes(tint.matter)) say(`${key}.${name}.matter`, `no matter ${tint.matter}`);
      if ('glow' in tint && !(tint.glow >= 0 && tint.glow <= 4)) say(`${key}.${name}.glow`, 'not from 0 to 4');
    }
  };
  const color = (key, name, where, own) => (typeof name === 'string' && own && Object.hasOwn(own, name) ? used.add(`${where}.${name}`) : say(key, `no colour ${JSON.stringify(name)} in ${where}`));
  const parts = (key, list, where, own) => {
    if (!Array.isArray(list) || !list.length) return say(key, 'no parts');
    list.forEach((part, i) => {
      if (!Array.isArray(part)) return say(`${key}[${i}]`, 'not a part');
      const [shape, name, ...rest] = part, kind = String(shape).replace(/2$/, '');
      if (!Object.hasOwn(SHAPES, kind)) say(`${key}[${i}]`, `no shape ${shape}`);
      else if (!SHAPES[kind](rest)) say(`${key}[${i}]`, `these are not the numbers of a ${shape}, or one is out of its limits`);
      color(`${key}[${i}]`, name, where, own);
    });
  };
  const number = (key, value, [least, most]) => within(least, most)(value) || say(key, `not a number from ${least} to ${most}`);
  const follow = (key, value, form) => {
    if (Array.isArray(form)) number(key, value, form);
    else if (form === WAY || form === LIGHT.lamp.at) (form === WAY ? isWay : isFar)(value) || say(key, `not ${form}`);
    else if (form === NAMED) {
      if (typeof value !== 'object') return say(key, `not ${NAMED}`);
      if (!keys(key, value, ['name', 'strength'])) return;
      color(`${key}.name`, value.name, 'palette', theme.palette);
      number(`${key}.strength`, value.strength, STRENGTH);
    } else if (keys(key, value, Object.keys(form))) for (const own of Object.keys(form)) if (Object.hasOwn(value, own)) follow(`${key}.${own}`, value[own], form[own]);
  };

  if (!keys('theme', theme, ['line', 'palette', 'light', 'things', 'camps', 'marks'])) return faults;
  palette('palette', theme.palette);
  for (const name of object.colors) color(`palette.${name}`, name, 'palette', theme.palette);
  if (keys('marks', theme.marks, object.marks)) for (const [name, own] of Object.entries(theme.marks)) color(`marks.${name}`, own, 'palette', theme.palette);
  follow('light', theme.light, LIGHT);
  parts('things', theme.things, 'palette', theme.palette);
  if (!row(isLine, isLine)(theme.line)) say('line', 'not two widths from 0.005 to 0.1');
  if (!Array.isArray(theme.camps) || theme.camps.length !== object.camps) return say('camps', `not ${object.camps}`), faults;
  const roles = Object.keys(object.roles);
  theme.camps.forEach((camp, k) => {
    const key = `camps[${k}]`, where = `${key}.palette`;
    if (!keys(key, camp, ['name', 'palette', 'token', 'base', ...roles], ['rim'])) return;
    palette(where, camp.palette);
    parts(`${key}.base`, camp.base, where, camp.palette);
    if (keys(`${key}.token`, camp.token, ['path', 'color', 'line'])) {
      for (const own of ['color', 'line']) color(`${key}.token.${own}`, camp.token[own], where, camp.palette);
      if (!/^M[\d\s.,a-z-]+z$/i.test(camp.token.path ?? '')) say(`${key}.token.path`, 'not a closed outline');
    }
    if (camp.rim && keys(`${key}.rim`, camp.rim, ['color'], ['only'])) {
      color(`${key}.rim.color`, camp.rim.color, where, camp.palette);
      for (const role of camp.rim.only ?? []) if (!roles.includes(role)) say(`${key}.rim.only`, `no role ${role}`);
    }
    for (const role of roles) {
      if (!camp[role] || !keys(`${key}.${role}`, camp[role], ['parts'], ['yaw', 'scale', 'lean'])) continue;
      if ('yaw' in camp[role]) number(`${key}.${role}.yaw`, camp[role].yaw, [-6.3, 6.3]);
      if ('scale' in camp[role]) number(`${key}.${role}.scale`, camp[role].scale, [0.5, 2]);
      if ('lean' in camp[role] && !row(within(-1, 1), isSpot, isSpot, isSpot)(camp[role].lean)) say(`${key}.${role}.lean`, 'not an angle from -1 to 1 and three places');
      parts(`${key}.${role}.parts`, camp[role].parts, where, camp.palette);
    }
    for (const name of Object.keys(camp.palette ?? {})) if (!used.has(`${where}.${name}`)) say(`${where}.${name}`, 'nothing is drawn with it');
  });
  for (const name of Object.keys(theme.palette ?? {})) if (!used.has(`palette.${name}`)) say(`palette.${name}`, 'nothing is drawn with it');
  return faults;
}
