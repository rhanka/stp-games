import type { Mode, Play } from '../mode';
import { createGhost, createTrace } from '../ghost';
import { allStars, save, starsOf } from '../progress';
import { doorsOf, GOALS, RUNS } from '../runs';
import { texts } from '../stories/classic';

const mode: Mode = {
  runs: (saved, level) => RUNS.map(({ id, shade, hour, plan, par, needs }) => {
    const best = saved.times[`${id}/${level}`];
    const wanted = par * GOALS[level].time;
    return {
      id, shade, hour, plan, name: texts.runs[id][0], stars: saved.stars[`${id}/${level}`] ?? 0, missing: Math.max(0, needs - allStars(saved)),
      notes: [texts.runs[id][1], best ? texts.best(texts.seconds(best), texts.seconds(wanted)) : texts.goal(texts.seconds(wanted))],
    };
  }),
  start(run, ride, level, saved) {
    const key = `${run.id}/${level}`;
    const doors = doorsOf(run.plan);
    const trace = createTrace(ride.slope);
    const wanted = RUNS.find(({ id }) => id === run.id)!.par * GOALS[level].time;
    const known = saved.ghosts[key];
    const ghost = known ? createGhost(ride.slope, known) : null;
    const need = Math.ceil(doors * GOALS[level].doors);
    const play: Play & { large: string; small: string } = {
      ghost, ball: null, danger: 0, large: '', small: '', news: null,
      step() {
        ghost?.step();
        if (ride.finish === null) trace.step(ride.rider);
        play.large = texts.seconds(ride.finish ?? ride.time);
        play.small = texts.doors(ride.gates, need);
      },
      score: () => ride.gates * 50 + ride.score + (ride.finish === null ? 0 : Math.max(0, Math.round((wanted * 1.6 - ride.finish) * 10)) * 5),
      end(_, now) {
        const { finish, gates } = ride;
        if (finish === null) return null;
        const [quick, clean] = [finish <= wanted, gates >= need];
        const stars = 1 + Number(quick) + Number(clean);
        const before = allStars(now);
        const last = now.times[key];
        now.stars[key] = Math.max(stars, now.stars[key] ?? 0);
        const record = !last || finish < last;
        if (record) {
          now.times[key] = finish;
          now.ghosts[key] = trace.text();
        }
        // The next run that has never been done waits at the station.
        const after = allStars(now);
        const at = RUNS.findIndex(({ id }) => id === run.id);
        const next = RUNS[at + 1];
        if (next && next.needs <= after && starsOf(now, next.id) === 0) now.run = next.id;
        save(now);
        const opened = RUNS.find(({ needs }) => needs > before && needs <= after);
        const time = texts.seconds(finish);
        const told = opened ? texts.opened(texts.runs[opened.id][0]) : !quick ? texts.slower(texts.seconds(wanted)) : !clean ? texts.fewer(need) : record && last ? texts.record : texts.perfect;
        return { result: 'won', score: play.score(ride), message: `${texts.arrived(time, stars)} ${told}` };
      },
    };
    return play;
  },
};
export default mode;
