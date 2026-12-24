// The way in: the button on the page of a game, and what waits for the rest. All else comes when it is pressed.
import type { FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { insist } from '../pwa/update';
import { useSettle } from '../shell/settle';
import { Icon } from '../shell/theme/Icon';
import type { DuoPageProps } from './DuoPage';
import type { DuoGame } from './game';
import { texts } from './entryTexts';
import type { Players } from './players';

export interface TogetherProps {
  module: GameModule;
  /** 2D or 3D, as chosen for this game. */
  view: string;
  onView(view: '2d' | '3d'): void;
  onLeave(): void;
  /** A round against the computer. */
  onAlone(): void;
}

export interface Together {
  /** The games that two devices can play, with the options of a round against the computer. */
  readonly games: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly Button: FunctionComponent<{ onClick(): void }>;
  readonly Page: FunctionComponent<TogetherProps>;
}

const GAMES: Readonly<Record<string, () => Promise<{ online: DuoGame }>>> = {
  'aligne-4': () => import('../games/aligne-4/online'),
};

type Loaded = Pick<DuoPageProps, 'game' | 'players'> & { DuoPage: FunctionComponent<DuoPageProps> };

export function openTogether(provider: () => Promise<{ players: Players }>): Together {
  const load = async (id: string): Promise<Loaded> => {
    const [{ DuoPage }, { online }, { players }] = await Promise.all([insist(() => import('./DuoPage')), insist(GAMES[id]), insist(provider)]);
    return { DuoPage, game: online, players };
  };

  return {
    games: { 'aligne-4': { mode: 'ordinateur' } },
    Button: ({ onClick }) => <button type="button" class="g-chip" onClick={onClick}><Icon name="share" />{texts.play}</button>,
    Page(props) {
      const [loaded, setLoaded] = useState<Loaded | null>(null);
      const [failed, setFailed] = useState(false);
      const id = props.module.meta.id;
      useEffect(() => {
        if (failed) return;
        let here = true;
        load(id).then((all) => { if (here) setLoaded(all); }, () => { if (here) setFailed(true); });
        return () => { here = false; };
      }, [id, failed]);
      useSettle(loaded ? null : 'loading');
      if (loaded) return <loaded.DuoPage {...props} game={loaded.game} players={loaded.players} />;
      return (
        <main class="g-theme g-start">
          <div class="g-panel">
            <h1 class="g-label">{texts.play}</h1>
            <p role="status">{failed ? texts.failed : texts.loading}</p>
            {failed && <button type="button" class="g-play" onClick={() => setFailed(false)}><Icon name="again" />{texts.again}</button>}
            <p><button type="button" class="g-chip" onClick={props.onLeave}><Icon name="back" />{texts.back}</button></p>
          </div>
        </main>
      );
    },
  };
}
