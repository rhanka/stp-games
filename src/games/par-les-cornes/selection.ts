import { h } from 'preact';
import type { GameSelection } from '../../core/contract';
import { Selection } from './Selection';
import { texts } from './texts';

export default {
  Panel: Selection,
  end(options, open) {
    return h('div', { class: 'end-actions' },
      h('button', { type: 'button', class: 'g-chip', onClick: () => open('vehicle', options) }, texts.changeRider));
  },
} satisfies GameSelection;
