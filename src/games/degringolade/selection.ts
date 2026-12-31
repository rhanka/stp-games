import { h } from 'preact';
import type { GameSelection } from '../../core/contract';
import { language } from '../../core/i18n';
import { views } from '../../shell/viewStore';
import { prepare, Selection } from './Selection';
import { sprintVisits, startSprint } from './sprint';
import { texts } from './texts';

const circuits = Object.keys(texts.circuits) as (keyof typeof texts.circuits)[];
const french = language === 'fr';
const backPresses = new WeakMap<HTMLButtonElement, number>();
type ButtonPointer = PointerEvent & { currentTarget: HTMLButtonElement };

export default {
  Panel: Selection,
  initial(id) {
    const { bolide, pilote, circuit } = views.of(id, ['bolide', 'pilote', 'circuit']);
    return bolide && pilote && circuit ? 'summary' : '';
  },
  end(options, open, start) {
    if (options.mode === 'sprint') {
      const visit = sprintVisits.get(options);
      const { back, rematch } = texts.sprint;
      const leave = () => open(visit?.entry ?? 'vehicle', visit?.classic ?? options);
      return h('div', { class: 'end-actions kart-end-actions kart-sprint-end' },
        h('button', { type: 'button', class: 'g-play', onClick: () => visit ? startSprint(visit, () => start(options)) : start(options) }, rematch),
        h('button', {
          type: 'button', class: 'g-chip', onClick: leave,
          // The result can appear while a finger is on the race. Only a new
          // press started here and released over Back can leave immediately.
          onPointerDown: (event: ButtonPointer) => {
            if (event.isPrimary && event.button === 0) backPresses.set(event.currentTarget, event.pointerId);
          },
          onPointerCancel: (event: ButtonPointer) => backPresses.delete(event.currentTarget),
          onPointerLeave: (event: ButtonPointer) => backPresses.delete(event.currentTarget),
          onPointerUp: (event: ButtonPointer) => {
            const button = event.currentTarget;
            const pointer = backPresses.get(button);
            backPresses.delete(button);
            if (pointer === event.pointerId &&
                document.elementFromPoint(event.clientX, event.clientY) === button) leave();
          },
        }, back));
    }
    const next = circuits[(circuits.indexOf(options.circuit as typeof circuits[number]) + 1) % circuits.length];
    const actions = [
      { label: french ? 'Course suivante' : 'Next race', async run() {
        const chosen = { ...options, circuit: next };
        if (!await prepare(chosen).catch(() => false) || !start(chosen)) open('race', chosen);
      } },
      { label: french ? 'Autre course' : 'Another race', run: () => open('race', options) },
      { label: french ? 'Changer de kart' : 'Change kart', run: () => open('vehicle', options) },
    ];
    return h('div', { class: 'end-actions kart-end-actions' }, actions.map(({ label, run }) =>
      h('button', { type: 'button', class: 'g-chip', onClick: run }, label)));
  },
} satisfies GameSelection;
