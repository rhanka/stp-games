import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/** Longest file times of at least 15 s in sampled jobs from CI runs 52126590411 and 52099016710
 * and Release runs 52134834211 and 52125463668, rounded up. Estimates for split files appear below. */
export const UNIT_TIMINGS: Readonly<Record<string, number>> = {
  'e2e/graph.unit.ts': 33,
  // Split the 466 s slow run by the measured share of each part, with 3 s per file for imports.
  'e2e/hands-1.unit.ts': 237,
  'e2e/hands-2.unit.ts': 236,
  'scripts/look/marks.test.ts': 105,
  'src/cities/city.test.ts': 16,
  'src/games/asteroides/levels.test.ts': 18,
  'src/games/bulles/levels0.test.ts': 18,
  'src/games/bulles/robot.test.ts': 21,
  'src/games/degringolade/balance.test.ts': 93,
  'src/games/degringolade/index.test.ts': 17,
  'src/games/dix-par-boite/index.test.ts': 17,
  'src/games/echecs/ladder.test.ts': 20,
  'src/games/ecris-et-hop/index.test.ts': 49,
  'src/games/flipper/fluid.test.ts': 19,
  'src/games/flipper/room.test.ts': 21,
  'src/games/flipper/scenes/eighty-days.test.ts': 27,
  'src/games/flipper/scenes/odyssey.test.ts': 16,
  'src/games/flipper/scenes/treasure-island.test.ts': 18,
  // Split the 240 s run in PR 345 by locally measured robot time, with 3 s per file for imports.
  'src/games/flipper/testing/balls/arabian-nights.test.ts': 10,
  'src/games/flipper/testing/balls/eighty-days.test.ts': 9,
  'src/games/flipper/testing/balls/hansel-and-gretel.test.ts': 34,
  'src/games/flipper/testing/balls/jack-et-le-haricot.test.ts': 120,
  'src/games/flipper/testing/balls/jungle-book.test.ts': 10,
  'src/games/flipper/testing/balls/momotaro.test.ts': 38,
  'src/games/flipper/testing/balls/norse-myths.test.ts': 11,
  'src/games/flipper/testing/balls/odyssey.test.ts': 10,
  'src/games/flipper/testing/balls/sleeping-beauty.test.ts': 11,
  'src/games/flipper/testing/balls/theseus.test.ts': 11,
  'src/games/flipper/testing/balls/treasure-island.test.ts': 9,
  'src/games/flipper/testing/balls/twenty-thousand-leagues.test.ts': 11,
  'src/games/flipper/testing/evening.test.ts': 20,
  'src/games/flipper/testing/order.test.ts': 37,
  'src/games/flipper/testing/over.test.ts': 26,
  'src/games/flipper/view3d.test.ts': 80,
  'src/games/grand-ressort/gears.test.ts': 34,
  'src/games/grand-ressort/levels.test.ts': 99,
  'src/games/grand-ressort/train.test.ts': 24,
  'src/games/labyrinthe/play.test.ts': 60,
  'src/games/nuit-des-huit-bras/arms.test.ts': 27,
  'src/games/nuit-des-huit-bras/rules.test.ts': 27,
  'src/games/petit-saut/budget.test.ts': 18,
  'src/games/petit-saut/course.test.ts': 235,
  'src/games/petit-saut/flight.test.ts': 15,
  'src/games/petit-saut/full.test.ts': 111,
  'src/games/petit-saut/giant.test.ts': 46,
  'src/games/petit-saut/lamps.test.ts': 18,
  'src/games/petit-saut/light.test.ts': 85,
  'src/games/petit-saut/obstacles/obstacles.test.ts': 34,
  'src/games/petit-saut/rules.test.ts': 22,
  'src/games/petit-saut/traps.test.ts': 81,
  'src/games/petit-saut/view3d.test.ts': 33,
  'src/games/petit-saut/whole.test.ts': 76,
  'src/games/quatre-cases-libres/index.test.ts': 33,
  'src/games/theatre-des-ombres/stages.test.ts': 16,
  'src/games/verger/press.test.ts': 25,
  'src/gl3d/board/board.test.ts': 31,
  'src/pwa/build.test.ts': 62,
  'src/shell/bothLanguages.test.ts': 67,
  'src/shell/games.test.ts': 44,
  'src/shell/helpWords.test.ts': 36,
  'src/tiles/tiles.test.ts': 27,
};

// Include some time for importing each file, including new files without a measurement.
export const unitSeconds = (file: string) => UNIT_TIMINGS[file] ?? 3;

function byCost<T>(files: readonly T[], pathOf: (file: T) => string) {
  return files.map((file) => {
    const path = pathOf(file);
    return { file, path, seconds: unitSeconds(path) };
  }).sort((a, b) => b.seconds - a.seconds || a.path.localeCompare(b.path, 'en'));
}

export function balanceUnits<T>(files: readonly T[], count: number, pathOf: (file: T) => string): T[][] {
  const parts = Array.from({ length: count }, () => ({ files: [] as T[], total: 0, longest: 0 }));
  for (const { file, seconds } of byCost(files, pathOf)) {
    // With two effective workers, half of the work plus half of the longest file bounds the elapsed time.
    const load = (part: (typeof parts)[number]) => part.total + Math.max(part.longest, seconds);
    const part = parts.reduce((least, next) => load(next) < load(least) ? next : least);
    part.files.push(file);
    part.total += seconds;
    part.longest = Math.max(part.longest, seconds);
  }
  return parts.map(({ files }) => files);
}

export default class UnitSequencer extends BaseSequencer {
  private pathOf = (file: TestSpecification) => relative(this.ctx.config.root, file.moduleId).replaceAll('\\', '/');

  async shard(files: TestSpecification[]) {
    const { count, index } = this.ctx.config.shard!;
    return balanceUnits(files, count, this.pathOf)[index - 1];
  }

  async sort(files: TestSpecification[]) {
    // Start the expensive files early so shorter ones can use the other workers.
    return this.ctx.config.shard ? byCost(files, this.pathOf).map(({ file }) => file) : super.sort(files);
  }
}
