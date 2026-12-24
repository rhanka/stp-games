/** For a story whose easy level is also shorter: a title that has `hard` steps gives `shorter` to the engine, the others do not carry it. */
import type { Condition, Paragraph, Scenario } from './format';

/** The story without its `hard` steps, before `easier` of rules.ts. No condition names what is gone; a text that is told only with it is not told. */
export function shorter(scenario: Scenario): Scenario {
  const steps = scenario.scenes.flatMap((scene) => scene.steps ?? []);
  const kept = new Set([...steps.filter(({ hard }) => !hard).flatMap(({ id, gives = [], easy }) => [id, ...(easy?.gives ?? gives)]), ...scenario.scenes.flatMap(({ gives = [] }) => gives)]);
  const gone = new Set(steps.flatMap(({ id, gives = [] }) => [id, ...gives]).filter((id) => !kept.has(id)));
  const without = (condition?: Condition) => condition?.flatMap((part) => (typeof part === 'string' ? (gone.has(part) ? [] : part) : { ...part, of: part.of.filter((id) => !gone.has(id)) }));
  const told = (paragraphs: Paragraph[]) => paragraphs.filter(({ when = [] }) => !when.some((part) => typeof part === 'string' && gone.has(part))).map((one) => (one.unless ? { ...one, unless: without(one.unless) } : one));
  const { play } = scenario;
  return {
    ...scenario,
    play: play && {
      ...play,
      clock: play.clock && { ...play.clock, ...play.clock.easy },
      moves: play.moves && Object.fromEntries(Object.entries(play.moves).filter(([id]) => !gone.has(id)).map(([id, move]) => [id, { ...move, ...move.easy }])),
    },
    quests: scenario.quests?.map((quest) => ({ ...quest, start: without(quest.start), done: without(quest.done)! })),
    facts: Object.fromEntries(Object.entries(scenario.facts).filter(([id]) => !gone.has(id))),
    scenes: scenario.scenes.map((scene) => ({
      ...scene,
      needs: without(scene.needs),
      text: told(scene.text),
      steps: scene.steps?.filter(({ hard }) => !hard).map((step) => ({ ...step, needs: without(step.needs) })),
    })),
  };
}
