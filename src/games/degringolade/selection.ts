import { h } from 'preact';
import type { GameSelection } from '../../core/contract';
import { language } from '../../core/i18n';
import { views } from '../../shell/viewStore';
import { prepare, Selection } from './Selection';
import { preview } from './preview';
import { sprintVisits, startSprint } from './sprint';
import { texts } from './texts';

const circuits = Object.keys(texts.circuits) as (keyof typeof texts.circuits)[];
const french = language === 'fr';

export default {
  Panel: Selection,
  initial(id) {
    const { bolide, pilote, circuit } = views.of(id, ['bolide', 'pilote', 'circuit']);
    return bolide && pilote && circuit ? 'summary' : '';
  },
  end(options, open, start) {
    if (preview && options.circuit === preview.value) return h('button', { type: 'button', class: 'g-play', onClick: () => start(options) }, texts.sprint.rematch);
    if (options.mode === 'sprint') {
      const visit = sprintVisits.get(options);
      const { back, rematch } = texts.sprint;
      return h('div', { class: 'end-actions kart-end-actions kart-sprint-end' },
        h('button', { type: 'button', class: 'g-play', onClick: () => visit ? startSprint(visit, () => start(options)) : start(options) }, rematch),
        h('button', { type: 'button', class: 'g-chip', onClick: () => open(visit?.entry ?? 'vehicle', visit?.classic ?? options) }, back));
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
