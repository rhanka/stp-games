// Progression along a level ladder (`rungs: true` with regions): next unwon rung, region rollover, first unwon rung and continuation past the grid.
import type { GameMeta, GameOption } from '../core/contract';
import { planStart } from './startPlan';

type Meta = Pick<GameMeta, 'options' | 'parts'>;
type Values = Readonly<Record<string, string>>;

/** The region option that splits a ladder into sequential chapters, or null when the ladder has no regions (or `when` restricts it to one mode). */
export function ladderRegionOption(meta: Meta, values: Values): GameOption | null {
  const { level, waiting } = planStart(meta, values);
  const region = level?.rungs && !waiting && meta.parts ? meta.options?.find((option) => option.id === meta.parts!.option) : undefined;
  return region && region.choices.length > 1 && level!.when?.option !== region.id ? region : null;
}

/** True when the current options describe a multi-chapter level game rather than strength or size rungs. */
export const isLevelLadder = (meta: Meta, values: Values): boolean => ladderRegionOption(meta, values) !== null;

const active = (meta: Meta, options: Values) => {
  const { level, waiting } = planStart(meta, options);
  return level?.rungs && !waiting ? { level, region: ladderRegionOption(meta, options) } : null;
};

const key = (region: string | undefined, level: string) => (region !== undefined ? `${region}/${level}` : level);
const pick = (options: Values, levelId: string, level: string, region?: GameOption | null, r?: string): Record<string, string> =>
  (region && r !== undefined ? { ...options, [region.id]: r, [levelId]: level } : { ...options, [levelId]: level });

function firstFree(won: ReadonlySet<string>, prefix: string, start: number): string {
  let n = start;
  while (won.has(`${prefix}${n}`)) n++;
  return String(n);
}

/** Unique key identifying the current ladder rung (`<region>/<level>` or `<level>`), or null outside a ladder. */
export function rungKey(meta: Meta, options: Values): string | null {
  const hit = active(meta, options);
  const value = hit ? options[hit.level.id] : '';
  return hit && value ? key(hit.region ? options[hit.region.id] : undefined, value) : null;
}

/** Options for the rung following this one (rolling over to the next region's first rung, or past the grid when `beyond: true`), or null at the end. */
export function nextRung(meta: Meta, options: Values): Record<string, string> | null {
  const hit = active(meta, options);
  if (!hit) return null;
  const { level, region } = hit;
  const current = options[level.id];
  const index = level.choices.findIndex(({ value }) => value === current);
  if (index >= 0 && index + 1 < level.choices.length) return pick(options, level.id, level.choices[index + 1].value);
  if (region) {
    const ri = region.choices.findIndex(({ value }) => value === options[region.id]);
    if (ri >= 0 && ri + 1 < region.choices.length) return pick(options, level.id, level.choices[0].value, region, region.choices[ri + 1].value);
  }
  if (!level.beyond) return null;
  const num = Number(current);
  return pick(options, level.id, String(Number.isInteger(num) && num >= level.choices.length ? num + 1 : level.choices.length + 1));
}

/** Next unwon ladder rung after `options` (across chapters, and past the grid when `beyond: true`), or null when all fixed levels are won. */
export function nextUnwonRung(meta: Meta, options: Values, wonKeys: ReadonlySet<string>): Record<string, string> | null {
  const hit = active(meta, options);
  if (!hit) return null;
  const { level, region } = hit;
  const rList: (string | undefined)[] = region ? region.choices.map(({ value }) => value) : [undefined];
  const ri = region ? rList.indexOf(options[region.id]) : 0;
  if (ri < 0) return null;
  const ci = level.choices.findIndex(({ value }) => value === options[level.id]);
  const num = Number(options[level.id]);
  const len = level.choices.length;
  const beyond = level.beyond === true && Number.isInteger(num) && num > len;
  const scan = (rStart: number, rEnd: number, from: (r: number) => number, to: (r: number) => number) => {
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = from(r); c < to(r); c++) {
        const cVal = level.choices[c].value;
        if (!wonKeys.has(key(rList[r], cVal))) return pick(options, level.id, cVal, region, rList[r]);
      }
    }
    return null;
  };
  const ahead = scan(ri, rList.length - 1, (r) => (r === ri ? (beyond ? len : Math.max(0, ci + 1)) : 0), () => len);
  if (ahead) return ahead;
  if (level.beyond) {
    const last = rList.at(-1);
    return pick(options, level.id, firstFree(wonKeys, last !== undefined ? `${last}/` : '', ri === rList.length - 1 && beyond ? num + 1 : len + 1), region, last);
  }
  return scan(0, ri, () => 0, (r) => (r === ri ? Math.max(0, ci) : len));
}

/** First ladder level not yet won, or null when nothing has been won yet or the game has no active ladder. */
export function firstUnwonRung(meta: Meta, baseOptions: Values, wonKeys: ReadonlySet<string>): Record<string, string> | null {
  if (wonKeys.size === 0) return null;
  const hit = active(meta, baseOptions);
  if (!hit) return null;
  const { level, region } = hit;
  const rList = region ? region.choices.map(({ value }) => value) : [undefined];
  for (const r of rList) {
    for (const c of level.choices) {
      if (!wonKeys.has(key(r, c.value))) return r !== undefined ? { [region!.id]: r, [level.id]: c.value } : { [level.id]: c.value };
    }
  }
  const last = rList.at(-1);
  const value = level.beyond ? firstFree(wonKeys, last !== undefined ? `${last}/` : '', level.choices.length + 1) : level.choices.at(-1)!.value;
  return last !== undefined ? { [region!.id]: last, [level.id]: value } : { [level.id]: value };
}

/** First unwon rung number past the declared grid when the current region allows continuation, or null. */
export function nextBeyondRung(meta: Meta, options: Values, wonKeys: ReadonlySet<string>): number | null {
  const hit = active(meta, options);
  const last = hit?.region?.choices.at(-1)?.value;
  if (!hit?.level.beyond || (hit.region && options[hit.region.id] !== last)) return null;
  return Number(firstFree(wonKeys, last !== undefined ? `${last}/` : '', hit.level.choices.length + 1));
}
