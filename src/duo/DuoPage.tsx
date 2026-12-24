// To play with a friend who is elsewhere: the friends, then the round. It comes when the button is pressed, never before.
import './duo.css';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { pageClock } from '../core/net/wire';
import { createSession, type Session } from '../core/session';
import '../shell/rest'; // it is there already: named here, the bundler leaves its file whole, and the first page as it was
import { createRoundRules } from '../shell/roundPolicy';
import { sound } from '../shell/sound/sound';
import { Icon, Pawn } from '../shell/theme/Icon';
import type { TogetherProps } from './entry';
import type { DuoGame, DuoRound } from './game';
import { type Friend, inTime, keepRight, LONGEST, type Me, nicknameOf, type Place, type Players, readFriends, takePlace } from './players';
import { RoundScreen } from './RoundScreen';
import { Alone, Sheet } from './Sheet';
import { texts } from './texts';

export interface DuoPageProps extends TogetherProps {
  game: DuoGame;
  players: Players;
}

/** A round and all that goes with it. */
export interface Opened {
  readonly friend: Friend;
  readonly place: Place;
  readonly round: DuoRound;
  readonly session: Session;
  stop(): void;
}

type Stage = { readonly at: 'list' } | { readonly at: 'asking' | 'refused'; readonly friend: Friend } | { readonly at: 'round'; readonly opened: Opened };

export function DuoPage({ module, view, onView, onLeave, onAlone, game, players }: DuoPageProps) {
  const { id } = module.meta;
  /** Undefined: not known yet. */
  const [me, setMe] = useState<Me | null>();
  const [friends, setFriends] = useState<readonly Friend[]>([]);
  const [stage, setStage] = useState<Stage>({ at: 'list' });
  /** What was asked before counts no more. */
  const asked = useRef(0);
  const current = useRef<Opened | null>(null);

  useEffect(() => {
    let here = true;
    void inTime(pageClock, () => players.me()).then((value) => { if (here) setMe(value && nicknameOf(value.nickname) !== null ? value : null); });
    const stop = players.follow((list) => setFriends(readFriends(list)));
    return () => {
      here = false;
      stop();
    };
  }, [players]);

  /** The round is over for this player, whatever its state. */
  const drop = () => {
    asked.current++;
    const opened = current.current;
    current.current = null;
    opened?.round.leave();
    opened?.stop();
  };
  useEffect(() => drop, []);

  const open = (friend: Friend, place: Place): Opened => {
    const round = game.start(module, place.connect, friend.nickname);
    const { policy } = createRoundRules(round.module.meta, signal({ vue: view }));
    const session = createSession(round.module, { policy, sound: sound.effect, hold: sound.hold });
    session.keep({ vue: view });
    const stops = [round.follow(session), keepRight(place, pageClock, round.close), session.stop, place.leave];
    return { friend, place, round, session, stop: () => stops.forEach((stop) => stop()) };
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
        <p role="alert">{texts.refused(stage.friend.nickname)}</p>
        <button type="button" class="g-play" onClick={toList}>{texts.toFriends}</button>
        <Alone onClick={alone}>{texts.alone}</Alone>
      </Sheet>
    );
  }
  return (
    <Sheet key="list" title={texts.title} onBack={onLeave}>
      {me === undefined && <p role="status">{texts.loading}</p>}
      {me === null && <p role="status">{texts.noAccount}</p>}
      {me && <Friends me={me} friends={friends} game={id} players={players} onPlay={(friend) => void play(friend)} />}
      <Alone onClick={alone}>{me && friends.some(({ link }) => link === 'waiting') ? texts.meanwhile : texts.alone}</Alone>
    </Sheet>
  );
}

interface FriendsProps {
  me: Me;
  friends: readonly Friend[];
  game: string;
  players: Players;
  onPlay(friend: Friend): void;
}

function Friends({ me, friends, game, players, onPlay }: FriendsProps) {
  const [news, setNews] = useState('');
  const [name, setName] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const say = (friend: Friend) => {
    if (friend.link === 'waiting') return me.kind === 'child' ? texts.sentChild : texts.sentAdult;
    if (friend.link === 'no') return texts.refused(friend.nickname);
    return friend.calls === game ? texts.calls(friend.nickname) : '';
  };
  const send = async () => {
    const nickname = nicknameOf(name);
    if (nickname === null) {
      setNews(texts.notNickname);
      field.current?.focus();
      return;
    }
    const done = await inTime(pageClock, () => players.ask(nickname).then(() => true));
    setNews(done ? texts.sent(nickname) : texts.notSent);
    if (done) setName('');
  };
  const calling = friends.filter(({ link, calls }) => link === 'friend' && calls === game).map(({ nickname }) => texts.calls(nickname)).join(' ');
  return (
    <>
      <p>{texts.me(me.nickname)}</p>
      <h2>{texts.friends}</h2>
      <p class="visually-hidden" role="status">{calling}</p>
      {friends.length === 0 && <p>{texts.none}</p>}
      <ul class="g-duo-friends">
        {friends.map((friend) => {
          const { nickname, link, calls } = friend;
          const joins = calls === game;
          return (
            <li key={friend.id}>
              <Pawn size="s" face={link === 'friend' ? 'smile' : 'calm'} />
              <div><strong>{nickname}</strong><p>{say(friend)}</p></div>
              {link === 'friend'
                ? <button type="button" class="g-chip" aria-label={joins ? texts.joinWith(nickname) : texts.playWith(nickname)} onClick={() => onPlay(friend)}><Icon name="play" />{joins ? texts.join : texts.play}</button>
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
        <label for="duo-nickname">{texts.nickname}</label>
        <input ref={field} id="duo-nickname" type="text" value={name} maxLength={LONGEST} autocomplete="off" autocapitalize="words" spellcheck={false} aria-describedby="duo-news" onInput={(event) => setName(event.currentTarget.value)} />
        <button type="submit" class="g-chip"><Icon name="add" />{texts.send}</button>
        <p id="duo-news" role="status">{news}</p>
      </form>
    </>
  );
}
