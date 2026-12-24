/** The first escape game: a scenario and its pictures. The rules are those of src/narrative/. */
import { language } from '../../core/i18n';
import { narrativeGame } from '../../narrative/game';
import { box } from './box';
import { gestures } from './gestures';
import { icons, pictures } from './pictures';
import scenario from './scenario.json' with { type: 'json' };

const learning = {
  fr: 'Observer, compter ce qui se cache, croiser deux indices, comparer des poids et répéter un rythme.',
  en: 'Looking closely, counting what hides, putting two clues together, comparing weights and repeating a rhythm.',
};

export default narrativeGame({ meta: { id: 'bac-endormi', learning: learning[language] }, scenario, pictures, gestures, hasMoreGestures: true, icons, cover: [], box });
