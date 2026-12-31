import { h } from 'preact';
import type { GameSelection } from '../../core/contract';
import { views } from '../../shell/viewStore';
import { Selection } from './Selection';
import { READY } from './tables/ready';
import { chooser } from './selection/texts';

export default {
  Panel: Selection,
  initial(id) {
    const { table } = views.of(id, ['table']);
    return READY.some(({ value }) => value === table) ? 'table' : '';
  },
  end(options, open) {
    return h('button', { type: 'button', class: 'g-chip', onClick: () => open('table', options) }, chooser.another);
  },
} satisfies GameSelection;
