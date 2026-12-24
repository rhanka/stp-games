/** What the page and the camp say of every world, also of one that is still on its way. */
import type { WorldId } from './ids';

export interface WorldNames {
  /** Label of the option. */
  name: string;
  /** "Record au jardin". */
  record: string;
  /** The small rule of this world, in one sentence for the game page. */
  twist: string;
}

export const NAMES: Readonly<Record<WorldId, { fr: WorldNames; en: WorldNames }>> = {
  jardin: {
    fr: {
      name: 'Jardin doré', record: 'au jardin',
      twist: 'Au jardin, le champignon violet te lance par-dessus la rangée suivante.',
    },
    en: {
      name: 'Golden garden', record: 'in the garden',
      twist: 'In the garden, the purple mushroom throws you over the next row.',
    },
  },
  village: {
    fr: {
      name: 'Village sous la neige', record: 'au village',
      twist: 'Au village, un pas de côté sur le verglas glisse de deux cases.',
    },
    en: {
      name: 'Snowy village', record: 'in the village',
      twist: 'In the village, a side step on the ice slides two cells.',
    },
  },
  port: {
    fr: {
      name: 'Port du matin', record: 'au port',
      twist: 'Au port, le tapis roulant t’emporte avec les caisses, dans le sens des flèches.',
    },
    en: {
      name: 'Morning harbour', record: 'in the harbour',
      twist: 'In the harbour, the moving belt carries you with the crates, the way the arrows point.',
    },
  },
  vallee: {
    fr: {
      name: 'Vallée d’avant', record: 'dans la vallée',
      twist: 'Dans la vallée, certains dos plongent un instant. Des bulles préviennent : change de place.',
    },
    en: {
      name: 'Valley of long ago', record: 'in the valley',
      twist: 'In the valley, some backs dive for a moment. Bubbles tell you first: change places.',
    },
  },
  marche: {
    fr: {
      name: 'Marché sous la pluie', record: 'au marché',
      twist: 'Au marché, des étals font demi-tour : un rond de lumière montre de quel côté ils vont repartir.',
    },
    en: {
      name: 'Market in the rain', record: 'at the market',
      twist: 'At the market, some stalls turn back: a ring of light shows which way they will go next.',
    },
  },
  toits: {
    fr: {
      name: 'Toits et gouttières', record: 'sur les toits',
      twist: 'Sur les toits, les enseignes s’allument l’une après l’autre, au rythme de la musique : saute sur celle qui brille.',
    },
    en: {
      name: 'Rooftops and gutters', record: 'on the roofs',
      twist: 'On the roofs, the signs light one after the other, on the beat of the music: hop onto the one that shines.',
    },
  },
  midi: {
    fr: {
      name: 'Midi pile', record: 'au désert',
      twist: 'Au désert, le soleil de midi brûle : marche dans l’ombre du tapis volant.',
    },
    en: {
      name: 'High noon', record: 'in the desert',
      twist: 'In the desert, the sun of noon burns: walk in the shade of the flying carpet.',
    },
  },
};
