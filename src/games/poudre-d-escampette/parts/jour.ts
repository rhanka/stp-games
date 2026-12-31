import type { Mode, Play } from '../mode';
import { save } from '../progress';
import { doorsOf, planOfDay } from '../runs';
import { texts } from '../stories/classic';

/** Seconds that a missed door costs. */
const LOST = 2;
/** Days since the first of 1970, by the clock on the wall. */
const today = () => {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
};

const mode: Mode = {
  runs({ day }) {
    const date = today();
    const tried = day.date === date;
    return [{
      ...planOfDay(date), id: `${date}`, name: texts.day.name, shade: null, stars: null, missing: 0,
      notes: [texts.day.note, tried ? texts.day.tried(texts.seconds(day.time)) : day.row > 0 && day.date === date - 1 ? texts.day.row(day.row) : texts.day.once],
    }];
  },
  start(run, ride) {
    const doors = doorsOf(run.plan);
    const total = () => (ride.finish ?? ride.time) + ride.missed * LOST;
    const play: Play & { large: string; small: string } = {
      ghost: null, ball: null, danger: 0, large: '', small: '', news: null,
      step() {
        play.large = texts.seconds(total());
        play.small = ride.missed ? texts.day.late(ride.missed * LOST) : texts.doors(ride.gates, doors);
      },
      score: () => ride.gates * 50 + ride.score + (ride.finish === null ? 0 : Math.max(0, Math.round((120 - total()) * 10)) * 5),
      end(_, saved) {
        if (ride.finish === null) return null;
        const [time, date, { day }] = [total(), Number(run.id), saved];
        const first = day.date !== date;
        if (first) {
          saved.day = { date, time, row: day.date === date - 1 ? day.row + 1 : 1 };
          save(saved);
        }
        const told = texts.seconds(time);
        return { result: 'won', score: play.score(ride), message: first ? texts.day.first(told, saved.day.row) : texts.day.again(told, texts.seconds(day.time)) };
      },
    };
    return play;
  },
};
export default mode;
