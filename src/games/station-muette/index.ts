/** An escape game for thirteen and over, in a cable station cut off by the sea: its first chapter. The rules are those of src/narrative/. */
import { language } from '../../core/i18n';
import { narrativeGame } from '../../narrative/game';
import { benchOf } from '../../narrative/gestures/Bench';
import { box } from './box';
import { icons, pictures } from './pictures';
import scenario from './scenario.json' with { type: 'json' };

const learning = {
  fr: 'Observer un objet sous toutes ses faces, le démonter dans le bon ordre et relier des indices.',
  en: 'Looking at an object from every side, taking it apart in the right order and linking clues.',
};

/** Here, so that the 3D that the bench needs is a file of the game: laterGestures.ts puts the objects on it. */
export { benchOf };

export default narrativeGame({ meta: { id: 'station-muette', learning: learning[language] }, scenario, pictures, gestures: {}, hasMoreGestures: true, icons, box });
