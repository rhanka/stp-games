// The way in: the button on the page of a game. All else comes when it is pressed, and the page of the game stays until it is there.
import type { FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { insist } from '../pwa/update';
import { Icon } from '../shell/theme/Icon';
import { texts } from './entryTexts';

export interface TogetherProps {
  module: GameModule;
  /** 2D or 3D, as chosen for this game. */
  view: string;
  onView(view: '2d' | '3d'): void;
  onLeave(): void;
  /** A round against the computer. */
  onAlone?(): void;
}

export type TogetherPage = FunctionComponent<TogetherProps>;
/** The pages with their accounts, in one import: `pageOf` is `pagesWith(players)`, of ./DuoPage. */
export type Pages = () => Promise<{ pageOf(id: string): Promise<TogetherPage> }>;

export interface Together {
  /** The games that two devices can play, with the options of a round against the computer. */
  readonly games: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly Button: FunctionComponent<{ id: string; onOpen(page: TogetherPage): void }>;
}

export const openTogether = (pages: Pages): Together => ({
  games: { 'aligne-4': { mode: 'ordinateur' } },
  Button({ id, onOpen }) {
    const [state, setState] = useState<'play' | 'loading' | 'failed'>('play');
    const here = useRef(true);
    useEffect(() => () => { here.current = false; }, []);
    const open = () => {
      if (state === 'loading') return;
      setState('loading');
      insist(pages).then(({ pageOf }) => pageOf(id)).then((page) => { if (here.current) onOpen(page); }, () => { if (here.current) setState('failed'); });
    };
    // In the row of the parts of a game: the characters leave it its place on every screen, and every choice stays above the dock.
    return <div class="g-parts"><button type="button" class="g-chip" aria-live="polite" onClick={open}><Icon name="share" />{texts[state]}</button></div>;
  },
});
