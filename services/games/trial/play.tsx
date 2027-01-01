import '@sentropic/design-system-themes/css/sent-tech.css';
import '../../../src/shell/shell.css';
import '../../../src/shell/theme/games.css';
import '../../../src/shell/theme/scenery.css';
import '../../../src/shell/theme/round.css';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { followInput } from '../../../src/core/input';
import { followColorMode } from '../../../src/shell/colorMode';
import { placeIcons } from '../../../src/shell/theme/Icon';
import game from '../../../src/games/aligne-4';
import { pagesWith } from '../../../src/duo/DuoPage';
import { playersOn } from '../../../src/duo/service';

const rules = document.querySelector<HTMLMetaElement>('meta[name="rules"]')!.content;
const players = playersOn({ rules });
const Duo = await pagesWith(players)('aligne-4');
const back = () => location.assign('/trial');

function Trial() {
  const [view, setView] = useState<'2d' | '3d'>('2d');
  return <Duo module={game} view={view} onView={setView} onLeave={back} />;
}

followColorMode();
followInput();
placeIcons();
render(<Trial />, document.querySelector('#app')!);
