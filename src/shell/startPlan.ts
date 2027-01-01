import { visualUnits } from '../core/words';
// Which option goes where on the start screen of a game: no DOM here.
import type { GameMeta, GameOption } from '../core/contract';
import { isLook, optionApplies } from '../core/options';

export interface StartPlan {
  /** What each choice downloads: a story, a world. Pictures over the levels. Not a way to play that only some choices download: it stays in its place. */
  part: GameOption | null;
  variant: GameOption | null;
  level: GameOption | null;
  /** True for easy, medium and hard: each choice then shows its rank in stars. */
  ranked: boolean;
  /** Three short choices stand on the table as pawns. Any other list is made of slabs. */
  pawns: boolean;
  /** Two people play: the levels keep their place, and wait. */
  waiting: boolean;
  /** Two or three choices side by side, under the level. */
  row: GameOption | null;
  settings: GameOption[];
}

const SCALES = [['facile', 'moyen', 'difficile'], ['easy', 'medium', 'hard']];
const VIEW = 'vue';
/** The value, in every game for two, of the option that gives the other side to the computer. */
const COMPUTER = 'ordinateur';
/** Letters that a plate of 108 px holds. */
const PLATE = 11;

const isScale = ({ choices }: GameOption) => SCALES.some((scale) => scale.length === choices.length && scale.every((value, index) => choices[index].value === value));

export const isLevel = (option: GameOption) => option.rungs === true || isScale(option);

/** More than three choices, or three with a long word, need several lines. */
export const needsLines = ({ choices }: GameOption) => choices.length > 3 || (choices.length === 3 && choices.some(({ label }) => label.split(' ').some((word) => visualUnits(word) > PLATE)));

/** The level of a round, when it is easy, medium or hard, or a rung of a ladder. */
export interface Rank {
  /** One to three: the stars of a round that is won. A ladder has none. */
  stars: number;
  label: string;
  /** How many rungs, when the level is one of a ladder. */
  rungs: number | null;
  /** The level just under it, to propose after a loss. */
  easier: { option: string; value: string; label: string } | null;
}

/** Null without such a level, or when two people play. */
export function levelRank(meta: Pick<GameMeta, 'options' | 'parts'>, values: Readonly<Record<string, string>>): Rank | null {
  const { level, waiting } = planStart(meta, values);
  if (!level || !isLevel(level) || waiting) return null;
  const index = level.choices.findIndex(({ value }) => value === values[level.id]);
  if (index < 0) {
    const raw = values[level.id];
    const num = Number(raw);
    if (!level.rungs || !level.beyond || typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw) || num <= level.choices.length) return null;
    const under = num - 1 <= level.choices.length ? level.choices[num - 2] : { value: String(num - 1), label: String(num - 1) };
    return { stars: 0, label: String(num), rungs: level.choices.length, easier: { option: level.id, value: under.value, label: under.label } };
  }
  const under = level.choices[index - 1];
  const rungs = level.rungs ? level.choices.length : null;
  return { stars: rungs ? 0 : index + 1, label: level.choices[index].label, rungs, easier: under ? { option: level.id, value: under.value, label: under.label } : null };
}

export function planStart({ options = [], parts }: Pick<GameMeta, 'options' | 'parts'>, values: Readonly<Record<string, string>>): StartPlan {
  const part = parts?.only ? null : options.find(({ id }) => id === parts?.option) ?? null;
  const variant = options.find((option) => option.id === parts?.variants?.option && optionApplies(option, values)) ?? null;
  const own = options.filter((option) => option.id !== VIEW && option !== part && option !== variant);
  const applying = own.filter((option) => optionApplies(option, values));
  // A look changes nothing of the round: it stands in the place of the levels only when there is nothing else to choose.
  const rules = applying.filter((option) => !isLook(option));
  const scale = applying.find(isLevel);
  const absent = scale ? undefined : own.find((option) => isLevel(option) && !applying.includes(option));
  // Another way to play can have a list of its own, such as lessons: it takes the place of the levels.
  const list = absent && applying.find(({ when, choices }) => when && when.option === absent.when?.option && choices.length > 3);
  const waiting = !list && absent?.when?.value === COMPUTER;
  // The levels of the computer keep their place, and wait. A size of grid with one level only has none to show, and nothing takes their place.
  const level = scale ?? list ?? (absent ? (waiting ? absent : null) : parts?.levels === false ? null : rules.find(({ choices }) => choices.length === 3) ?? rules[0] ?? applying[0] ?? null);
  const others = applying.filter((option) => option !== level);
  const row = others.find(({ choices }) => choices.length === 2 || choices.length === 3) ?? null;
  const view = options.filter((option) => option.id === VIEW && optionApplies(option, values));
  return {
    part,
    variant,
    level,
    ranked: level !== null && isScale(level),
    pawns: level?.choices.length === 3 && level.choices.every(({ label }) => visualUnits(label) <= PLATE),
    waiting,
    row,
    settings: [...view, ...others.filter((option) => option !== row)],
  };
}
