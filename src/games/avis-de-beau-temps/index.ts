/** An escape game for ten and over, whose key is the weather: a scenario and its pictures. The rules are those of src/narrative/. A draft: it opens by its address only, until all its pictures are here. */
import { language } from '../../core/i18n';
import { narrativeGame } from '../../narrative/game';
import { box } from './box';
import { gestures } from './gestures';
import { icons, pictures } from './pictures';
import scenario from './scenario.json' with { type: 'json' };

const learning = {
  fr: 'Relier un caractère à un indice, retourner une image dans sa tête, écouter un ordre et choisir le bon moment.',
  en: 'Linking a temper to a clue, turning a picture over in your head, listening for an order and choosing the right moment.',
};

export default narrativeGame({ meta: { id: 'avis-de-beau-temps', learning: learning[language], draft: true }, scenario, pictures, gestures, hasMoreGestures: true, icons, box });
