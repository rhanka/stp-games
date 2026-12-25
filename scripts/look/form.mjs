// The form of a theme of the chess (src/gl3d/theme.ts). The page trusts the file: whatever is wrong in it has to be told here, by the name of its key.
import { MATERIALS } from '../../src/gl3d/materials';

const HEX = /^#[0-9a-f]{6}$/;
const isNumber = Number.isFinite;
const numbers = (count) => (value) => Array.isArray(value) && value.length === count && value.every(isNumber);
const isRow = numbers(5), isPoint = numbers(4), isPlace = numbers(3);
/** What comes after the shape and the colour of a part. */
const SHAPES = {
  loft: ([sides, turn, ...rows]) => Number.isInteger(sides) && sides > 2 && isNumber(turn) && rows.length > 1 && rows.every(isRow),
  limb: (points) => points.length > 1 && points.every(isPoint),
  plate: ([place, turns, depth, ...outline]) => isPlace(place) && isPlace(turns) && isNumber(depth) && outline.length > 5 && outline.length % 2 === 0 && outline.every(isNumber),
  ball: (own) => own.length > 3 && own.length < 7 && own.every(isNumber),
  cone: (own) => own.length > 4 && own.length < 8 && own.every(isNumber),
  box: (own) => (own.length === 6 || own.length === 9) && own.every(isNumber),
};
const [NUMBER, PLACE, NAMED] = ['a number', 'three numbers', 'a name of the palette and a strength'];
const LIGHT = {
  mood: {
    key: { direction: PLACE, color: NAMED, soft: NUMBER }, shadow: NUMBER, sky: NAMED, bounce: NAMED, rim: { direction: PLACE, color: NAMED },
    window: { direction: PLACE, outer: NUMBER, inner: NUMBER, color: NAMED }, occlusion: { radius: NUMBER, strength: NUMBER },
    exposure: NUMBER, saturation: NUMBER, vignette: NUMBER, shine: NUMBER,
    backdrop: { top: NAMED, middle: NAMED, bottom: NAMED, horizon: NUMBER, glow: { x: NUMBER, y: NUMBER, radius: NUMBER, color: NAMED } },
  },
  lamp: { at: PLACE, color: NAMED, reach: NUMBER },
};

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
      else if (!SHAPES[kind](rest)) say(`${key}[${i}]`, `these are not the numbers of a ${shape}`);
      color(`${key}[${i}]`, name, where, own);
    });
  };
  const follow = (key, value, form) => {
    if (form === NUMBER ? !isNumber(value) : form === PLACE && !isPlace(value)) say(key, `not ${form}`);
    else if (form === NAMED) {
      if (typeof value !== 'object') return say(key, `not ${NAMED}`);
      if (!keys(key, value, ['name', 'strength'])) return;
      color(`${key}.name`, value.name, 'palette', theme.palette);
      if (!isNumber(value.strength)) say(`${key}.strength`, `not ${NUMBER}`);
    } else if (typeof form === 'object' && keys(key, value, Object.keys(form))) for (const own of Object.keys(form)) if (Object.hasOwn(value, own)) follow(`${key}.${own}`, value[own], form[own]);
  };

  if (!keys('theme', theme, ['line', 'palette', 'light', 'things', 'camps', 'marks'])) return faults;
  palette('palette', theme.palette);
  for (const name of object.colors) color(`palette.${name}`, name, 'palette', theme.palette);
  if (keys('marks', theme.marks, object.marks)) for (const [name, own] of Object.entries(theme.marks)) color(`marks.${name}`, own, 'palette', theme.palette);
  follow('light', theme.light, LIGHT);
  parts('things', theme.things, 'palette', theme.palette);
  if (!numbers(2)(theme.line)) say('line', 'not two numbers');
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
      for (const own of ['yaw', 'scale']) if (own in camp[role] && !isNumber(camp[role][own])) say(`${key}.${role}.${own}`, `not ${NUMBER}`);
      if ('lean' in camp[role] && !isPoint(camp[role].lean)) say(`${key}.${role}.lean`, 'not four numbers');
      parts(`${key}.${role}.parts`, camp[role].parts, where, camp.palette);
    }
    for (const name of Object.keys(camp.palette ?? {})) if (!used.has(`${where}.${name}`)) say(`${where}.${name}`, 'nothing is drawn with it');
  });
  for (const name of Object.keys(theme.palette ?? {})) if (!used.has(`palette.${name}`)) say(`palette.${name}`, 'nothing is drawn with it');
  return faults;
}
