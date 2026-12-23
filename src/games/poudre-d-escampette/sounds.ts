/** What is heard: only what is seen. */
import type { GameContext } from '../../core/contract';
import { createCues } from '../../core/cues';
import type { Play } from './mode';
import type { Ride } from './rules';

export function createSounds(sound: GameContext['sound']): (ride: Ride, play: Play) => void {
  const cues = createCues(sound);
  let near = false;
  return ({ events }, play) => {
    for (const event of events) {
      if (event.type === 'jump') cues.add('hop');
      else if (event.type === 'land') cues.add(event.trick ? 'pickup' : event.hard > 4 ? 'move' : undefined);
      else if (event.type === 'fall' || event.type === 'burst') cues.add('pop');
      else if (event.type === 'push') cues.add('flip');
      else if (event.type === 'gate') cues.add(event.passed ? 'tap' : 'error');
      else if (event.type === 'bounce' || event.type === 'wobble') cues.add('bump');
      else if (event.type === 'finish') cues.add('step');
    }
    if (play.news) cues.add('step');
    if (play.danger > 0.75 && !near) cues.add('warn');
    near = play.danger > 0.6;
    cues.play();
  };
}
