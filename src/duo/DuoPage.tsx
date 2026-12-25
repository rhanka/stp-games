// To play with a friend who is elsewhere: the friends, then the round. It comes when the button is pressed, never before.
import './duo.css';
import { type ReadonlySignal, signal } from '@preact/signals';
import type { Ref } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { pageClock } from '../core/net/wire';
import { createSession, type Session } from '../core/session';
import '../shell/rest'; // it is there already: named here, the bundler leaves its file whole, and the first page as it was
import { insist } from '../pwa/update';
import { createRoundRules } from '../shell/roundPolicy';
import { sound } from '../shell/sound/sound';
import { Icon, Pawn } from '../shell/theme/Icon';
import { readFriends, readMe } from './accounts';
import type { TogetherPage, TogetherProps } from './entry';
import type { DuoGame, DuoRound } from './game';
import { type Friend, inTime, keepRight, type Me, type Place, type Players, type Shut, takePlace } from './players';
import { ScreenPage } from './ScreenPage';
import type { Screen, Screens } from './screens';
import { RoundScreen } from './RoundScreen';
import { Alone, Sheet } from './Sheet';
import { texts } from './texts';
import { nicknameFrom, words } from './words';

export interface DuoPageProps extends TogetherProps {
  game: DuoGame;
  players: Players;
  /** Without them, no button leads there. */
  screens?: () => Promise<Screens>;
}

const GAMES: Readonly<Record<string, () => Promise<{ online: DuoGame }>>> = {
  'aligne-4': () => import('../games/aligne-4/online'),
};

/** With the accounts: gives the page of a game once the game is there. */
export const pagesWith = (players: Players, screens?: () => Promise<Screens>) => async (id: string): Promise<TogetherPage> => {
  const { online } = await insist(GAMES[id]);
  return (props) => <DuoPage {...props} game={online} players={players} screens={screens} />;
};

/** A round and all that goes with it. */
export interface Opened {
  readonly friend: Friend;
  readonly place: Place;
  readonly round: DuoRound;
  readonly session: Session;
  /** The right to play has lapsed, and the service has not answered: nobody knows here how the round is. */
  readonly doubt: ReadonlySignal<boolean>;
  /** Asks everything again, now. */
  ask(): void;
  stop(): void;
}

type Stage = { readonly at: 'list' } | { readonly at: 'asking' | 'refused'; readonly friend: Friend } | { readonly at: 'round'; readonly opened: Opened } | { readonly at: 'screen'; readonly screen: Screen };

export function DuoPage({ module, view, onView, onLeave, onAlone, game, players, screens }: DuoPageProps) {
  const { id } = module.meta;
  /** Undefined: not known yet. */
  const [me, setMe] = useState<Me | null>();
  const [friends, setFriends] = useState<readonly Friend[]>([]);
  const [shut, setShut] = useState<Shut | null>(null);
  const [stage, setStage] = useState<Stage>({ at: 'list' });
  /** Counted at each return from a screen: this device can have another person since. */
  const [visits, setVisits] = useState(0);
  /** What was asked before counts no more. */
  const asked = useRef(0);
  const current = useRef<Opened | null>(null);

  useEffect(() => {
    let here = true;
    let missed = false;
    const askMe = () => {
      missed = false;
      void inTime(pageClock, async () => ({ value: await players.me() })).then((answer) => {
        if (!here) return;
        missed = !answer;
        if (answer) setMe(readMe(answer.value));
        else setShut((why) => why ?? 'away');
      });
    };
    askMe();
    const stop = players.follow((list, why = null) => {
      setShut(why);
      if (list === undefined) return; // what is on the screen stays
      setFriends(readFriends(list));
      if (missed) askMe();
    });
    return () => {
      here = false;
      stop();
    };
  }, [players, visits]);

  const letGo = () => {
    asked.current++;
    const opened = current.current;
    current.current = null;
    return opened;
  };
  /** The player leaves: the round is over for both, whatever its state. */
  const drop = () => {
    const opened = letGo();
    opened?.round.leave();
    opened?.place.leave();
    opened?.stop();
  };
  // The page goes without a word of its player: the seat is kept, and the friend reads that the connection is lost.
  useEffect(() => () => {
    const opened = letGo();
    opened?.round.close();
    opened?.stop();
  }, []);

  const open = (friend: Friend, place: Place): Opened => {
    const round = game.start(module, place.connect, friend.nickname);
    const { policy } = createRoundRules(round.module.meta, signal({ vue: view }));
    const session = createSession(round.module, { policy, sound: sound.effect, hold: sound.hold, beat: sound.beat });
    session.keep({ vue: view });
    const doubt = signal(false);
    const right = keepRight(place, pageClock, round.close, (isIn) => { doubt.value = isIn; });
    const ask = () => {
      right.ask();
      round.retry();
    };
    const stops = [round.follow(session), right.stop, session.stop];
    return { friend, place, round, session, doubt, ask, stop: () => stops.forEach((stop) => stop()) };
  };
  const play = async (friend: Friend) => {
    drop();
    const own = asked.current;
    setStage({ at: 'asking', friend });
    const place = await takePlace(players, id, friend.id, pageClock);
    if (own !== asked.current) {
      place?.leave();
      return;
    }
    if (!place) {
      setStage({ at: 'refused', friend });
      return;
    }
    current.current = open(friend, place);
    setStage({ at: 'round', opened: current.current });
  };
  const toList = () => {
    drop();
    setStage({ at: 'list' });
  };
  const alone = () => {
    drop();
    onAlone();
  };

  if (stage.at === 'round') {
    const { opened } = stage;
    return (
      <RoundScreen
        key={opened.session}
        opened={opened}
        onView={onView}
        onRefused={() => {
          drop();
          setStage({ at: 'refused', friend: opened.friend });
        }}
        onAgain={() => void play(opened.friend)}
        onLeave={toList}
        onAlone={alone}
      />
    );
  }
  if (stage.at === 'screen' && screens) {
    return (
      <ScreenPage
        key={stage.screen}
        screen={stage.screen}
        load={screens}
        onBack={() => {
          setMe(undefined);
          setFriends([]);
          setVisits((count) => count + 1);
          setStage({ at: 'list' });
        }}
      />
    );
  }
  if (stage.at === 'asking') {
    return (
      <Sheet key="asking" title={stage.friend.nickname} onBack={toList}>
        <p role="status">{texts.asking}</p>
        <button type="button" class="g-chip" onClick={toList}><Icon name="close" />{texts.cancel}</button>
      </Sheet>
    );
  }
  if (stage.at === 'refused') {
    return (
      <Sheet key="refused" title={stage.friend.nickname} onBack={toList}>
        <p role="alert">{shut ? texts.shut[shut] : texts.refused(stage.friend.nickname)}</p>
        <button type="button" class="g-play" onClick={toList}>{texts.toFriends}</button>
        <Alone onClick={alone}>{texts.alone}</Alone>
      </Sheet>
    );
  }
  return (
    <Sheet key="list" title={texts.title} onBack={onLeave}>
      {shut && <p role="status">{texts.shut[shut]}</p>}
      {shut === 'away' && (
        <button
          type="button"
          class="g-chip"
          onClick={() => {
            setShut(null);
            setVisits((count) => count + 1);
          }}
        >
          <Icon name="again" />{texts.retry}
        </button>
      )}
      {me === undefined && !shut && <p role="status">{texts.loading}</p>}
      {me === null && <p role="status">{texts.noAccount}</p>}
      {screens && (me === null ? ['device', 'join'] as const : me?.kind === 'adult' ? ['family'] as const : []).map((screen) => (
        <button key={screen} type="button" class="g-chip" onClick={() => setStage({ at: 'screen', screen })}><Icon name={screen === 'device' ? 'add' : 'adult'} />{texts.screens[screen]}</button>
      ))}
      {me && <Friends me={me} friends={friends} game={id} players={players} shut={shut} onPlay={(friend) => void play(friend)} />}
      <Alone onClick={alone}>{me && friends.some(({ link }) => link === 'waiting') ? texts.meanwhile : texts.alone}</Alone>
    </Sheet>
  );
}

interface FriendsProps {
  me: Me;
  friends: readonly Friend[];
  game: string;
  players: Players;
  shut: Shut | null;
  onPlay(friend: Friend): void;
}

function Friends({ me, friends, game, players, shut, onPlay }: FriendsProps) {
  const [news, setNews] = useState('');
  const [name, setName] = useState<readonly [number, number]>([0, 0]);
  const field = useRef<HTMLSelectElement>(null);
  const say = (friend: Friend) => {
    if (friend.link === 'waiting') return me.kind === 'child' ? texts.sentChild : texts.sentAdult;
    if (friend.link === 'no') return texts.refused(friend.nickname);
    return friend.calls === game ? texts.calls(friend.nickname) : '';
  };
  const send = async () => {
    const nickname = nicknameFrom(name);
    const done = nickname !== null && await inTime(pageClock, () => players.ask(name).then(() => true));
    setNews(done ? texts.sent(nickname) : texts.notSent);
  };
  const calling = friends.filter(({ link, calls }) => link === 'friend' && calls === game).map(({ nickname }) => texts.calls(nickname)).join(' ');
  return (
    <>
      <p>{texts.me(me.nickname)}</p>
      <h2>{texts.friends}</h2>
      <p class="visually-hidden" role="status">{calling}</p>
      {friends.length === 0 && !shut && <p>{texts.none}</p>}
      <ul class="g-duo-friends">
        {friends.map((friend) => {
          const { nickname, link, calls } = friend;
          const joins = calls === game;
          return (
            <li key={friend.id}>
              <Pawn size="s" face={link === 'friend' ? 'smile' : 'calm'} />
              <div><strong>{nickname}</strong><p>{say(friend)}</p></div>
              {link === 'friend'
                ? <button type="button" class="g-chip" disabled={shut !== null} aria-label={joins ? texts.joinWith(nickname) : texts.playWith(nickname)} onClick={() => onPlay(friend)}><Icon name="play" />{joins ? texts.join : texts.play}</button>
                : (
                  <button
                    type="button"
                    class="g-chip"
                    aria-label={link === 'waiting' ? texts.cancelWith(nickname) : texts.removeWith(nickname)}
                    onClick={() => {
                      void players.cancel(friend.id).catch(() => {});
                      field.current?.focus(); // the button goes with its line
                    }}
                  >
                    <Icon name="close" />{link === 'waiting' ? texts.cancel : texts.remove}
                  </button>
                )}
            </li>
          );
        })}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <fieldset>
          <legend>{texts.nickname}</legend>
          <Words first={field} label={texts.animal} list={words.animals} value={name[0]} onChoice={(at) => setName([at, name[1]])} />
          <Words label={texts.trait} list={words.traits} value={name[1]} onChoice={(at) => setName([name[0], at])} />
        </fieldset>
        <button type="submit" class="g-chip" disabled={shut !== null}><Icon name="add" />{texts.send}</button>
        <p id="duo-news" role="status">{news}</p>
      </form>
    </>
  );
}

interface WordsProps {
  label: string;
  list: readonly string[];
  value: number;
  onChoice(at: number): void;
  first?: Ref<HTMLSelectElement>;
}

/** One word of the closed list, in the order of the alphabet: nobody writes a nickname. */
const Words = ({ label, list, value, onChoice, first }: WordsProps) => (
  <select ref={first} aria-label={label} value={value} onChange={(event) => onChoice(Number(event.currentTarget.value))}>
    {list.map((word, at) => ({ word, at })).sort((one, two) => one.word.localeCompare(two.word)).map(({ word, at }) => <option key={at} value={at}>{word}</option>)}
  </select>
);
