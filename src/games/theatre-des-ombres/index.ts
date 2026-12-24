/** An escape game for seven and over, where shadows do what things cannot: a scenario, its pictures and its walls. The rules are those of src/narrative/. */
import { language } from '../../core/i18n';
import { narrativeGame } from '../../narrative/game';
import { shorter } from '../../narrative/shorter';
import { box } from './box';
import { gestures } from './gestures';
import { icons, pictures } from './pictures';
import scenario from './scenario.json' with { type: 'json' };

const learning = {
  fr: 'Se représenter des formes dans l’espace, essayer et corriger, mettre des faits dans l’ordre et relier des indices.',
  en: 'Picturing shapes in space, trying and correcting, putting facts in order and linking clues.',
};

export default narrativeGame({ meta: { id: 'theatre-des-ombres', learning: learning[language] }, scenario, pictures, gestures, hasMoreGestures: true, shorter, icons, box });
