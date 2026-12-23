/** An escape game for thirteen and over: a scenario and its pictures. The rules are those of src/narrative/. */
import { language } from '../../core/i18n';
import { narrativeGame } from '../../narrative/game';
import { box } from './box';
import { gestures } from './gestures';
import { icons, pictures } from './pictures';
import scenario from './scenario.json' with { type: 'json' };

const learning = {
  fr: 'Relier des détails sans rapport, douter de ce qui semblait sûr, s’orienter sur un plan et raisonner par élimination.',
  en: 'Linking details that seem unrelated, doubting what looked certain, finding your way on a plan and reasoning by elimination.',
};

export default narrativeGame({ meta: { id: 'gare-en-retard', learning: learning[language] }, scenario, pictures, gestures, hasMoreGestures: true, icons, cover: [], box });
