// Which option goes where on the start screen of a game: no DOM here.
import type { GameMeta, GameOption } from '../core/contract';
import { optionApplies } from '../core/options';

export interface StartPlan {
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

/** More than three choices, or three with a long word, need several lines. */
export const needsLines = ({ choices }: GameOption) => choices.length > 3 || (choices.length === 3 && choices.some(({ label }) => label.split(' ').some((word) => word.length > PLATE)));

export function planStart({ options = [] }: Pick<GameMeta, 'options'>, values: Readonly<Record<string, string>>): StartPlan {
  const own = options.filter((option) => option.id !== VIEW);
  const applying = own.filter((option) => optionApplies(option, values));
  const scale = applying.find(isScale);
  const absent = scale ? undefined : own.find((option) => isScale(option) && !applying.includes(option));
  const waiting = absent?.when?.value === COMPUTER;
  // The levels of the computer keep their place, and wait. A size of grid with one level only has none to show, and nothing takes their place.
  const level = scale ?? (absent ? (waiting ? absent : null) : applying.find(({ choices }) => choices.length === 3) ?? applying[0] ?? null);
  const others = applying.filter((option) => option !== level);
  const row = others.find(({ choices }) => choices.length === 2 || choices.length === 3) ?? null;
  const view = options.filter((option) => option.id === VIEW && optionApplies(option, values));
  return {
    level,
    ranked: level !== null && isScale(level),
    pawns: level?.choices.length === 3 && level.choices.every(({ label }) => label.length <= PLATE),
    waiting,
    row,
    settings: [...view, ...others.filter((option) => option !== row)],
  };
}
