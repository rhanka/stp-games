import { signal } from '@preact/signals';
import type { Action, Chapter, GameContext, GameInstance, GameMeta, GameModule, Outcome, Rect } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { texts as tileTexts } from '../../tiles/texts';
import { box } from './box';
import { instrument } from './instrument';
import { layout, pick, places, view, type Layout } from './layout';
import { answer, hint, onBeat, period, play, replay, seat, start, timed, undo, type State } from './rules';
import { texts as t } from './texts';
import { paces, resume, save, tunes } from './tunes';
import { draw, type Picture } from './view';
import { cameraFor, drawPool } from './view3d';

function target(l: Layout, id: number): Rect {
  if (id === 5) return l.buttons[1];
  const { x,y,radius } = places(l,4)[id];
  return { x:x-radius, y:y-radius, width:2*radius, height:2*radius };
}
const meta: GameMeta = {
  id:'echo', title:t.title, summary:t.summary, learning:t.learning, rules:t.rules,
  view, wide:{ height:320 }, players:1, fingers:2, categories:['memoire'],
  educational:true, // The child learns to reverse a sequence and keep a steady beat.
  energy:'calm', // No race, and even a missed beat brings a slower call.
  options:[
    { id:'pace', label:t.pace, default:'river', choices:paces.map((value,i) => ({value,label:t.speeds[i]})) },
    { id:'vue', label:t.view, default:'3d', choices:[{value:'2d',label:'2D'},{value:'3d',label:'3D'}] },
  ],
  tutorial:t.lesson.map((step,i) => {
    const id = [-1,-1,0,2,-1,5][i];
    return { ...step, start:i === 1 ? undefined : { prepared:['call','','wave','sun','more','help'][i] },
      target:id < 0 ? undefined : target(layout(),id), action:['','','wave','sun','','help'][i] || undefined };
  }),
};

function label(s: State): string {
  if (s.phase === 'won') return t.won;
  if (s.phase === 'move') return t.move;
  if (s.phase === 'listen') return s.slower ? t.slower : t.listen;
  if (s.half !== null) return t.other;
  if (hint(s).length === 2) return t.both;
  if (timed(s) && onBeat(s)) return t.ready;
  if (s.tune.rhythm) return s.tune.reverse ? t.backBeat : t.rhythm;
  return s.tune.reverse ? t.reverse : t.turn;
}

/** Scan the far row then the near one, both from the left. After a crossing
 * it is the same list of places, with the new stone at each place. */
function navigate(s: State, from: number, key: Action) {
  const n = s.tune.stones, back = Math.ceil(n/2);
  const order = Array.from({length:n},(_,id) => id);
  const rank = (id:number) => seat(s,id) < back ? seat(s,id) : n+back-1-seat(s,id);
  order.sort((a,b) => rank(a)-rank(b));
  const row = from >= n ? [n,n+1,n+2] : order;
  if (key === 'down') return from >= n ? order[0] : n;
  if (key === 'up') return from >= n ? order[0] : n+2;
  const i = row.indexOf(from);
  return row[(i + row.length + (key === 'left' ? -1 : 1)) % row.length];
}

function create(ctx: GameContext): GameInstance {
  const prepared = ctx.prepared ?? '';
  const kept = resume(prepared);
  let level = kept?.level ?? 0;
  const pace = kept?.state.pace ?? paces.find(v => v === ctx.options.pace) ?? 'river';
  const state = kept?.state ?? start(tunes[0],pace);
  const lesson = ['wave','sun','help'].includes(prepared);
  if (lesson) {
    state.phase = 'answer';
    state.time = 0;
    state.count = prepared === 'sun' ? 1 : 0;
  }
  if (prepared === 'more') state.length = 3;
  const p: Picture = { state, layout:layout(), focus:-1, age:Array(6).fill(60), label:'', buttons:t.buttons };
  const music = instrument(p,ctx.sound);
  const solid = ctx.options.vue === '3d';
  let camera = cameraFor(p.layout);
  let still = false;
  const status = signal('');
  const outcome = signal<Outcome|null>(null);
  const score = signal(level);
  const chapter = signal<Chapter>({ name:'', count:'' });
  const saves = signal('');
  const progress = signal(ctx.progress === 'done' ? 'done' : '');
  let hintTicks = 0;
  let early: { id: number; at: number }[] = [];
  let lastStone = -1;
  let lastTap = -Infinity;
  let clock = 0;
  const names = (ids: readonly number[]) => ids.map(id => id < p.state.tune.stones ? t.stones[id] : t.buttons[id-p.state.tune.stones]).join(' + ');
  const say = (detail = '', title = label(p.state)) => {
    hintTicks = 0;
    p.label = title;
    status.value = [title,detail].filter(Boolean).join(' · ');
  };
  const keep = () => { saves.value = save(level,p.state); };
  const chapterOf = () => {
    chapter.value = { name:tileTexts.level, count:`${level+1}/${tunes.length}` };
  };
  chapterOf();
  if (kept) { keep(); say('',t.resume); }
  else if (prepared && !lesson && !['call','more'].includes(prepared)) say('',t.damaged);
  else if (progress.value === 'done' && !prepared) say(t.end);
  else say(prepared ? '' : t.chapters[0]);

  function answerWith(id: number, at = clock) {
    const s = p.state;
    p.state = play(s,id);
    if (p.state === s) return;
    lastStone = id;
    lastTap = at;
    if (p.state.phase === 'won') {
      score.value = ++level;
      if (level === tunes.length) {
        saves.value = '';
        progress.value = 'done';
        say();
        outcome.value = { result:'won', score:level, message:t.end };
        return;
      }
      p.state = start(tunes[level],pace);
      chapterOf();
      say(level % 10 === 0 ? t.chapters[Math.floor(level/10)] : '',t.fresh);
    } else if (p.state.length > s.length) say('',t.growth);
    else say(p.state.phase === 'answer' ? names([id]) : '');
    keep();
    if (lesson && (p.state.phase === 'answer' || p.state.length > s.length)) ctx.did?.(id === 0 ? 'wave' : id === 2 ? 'sun' : 'note');
  }
  function press(id: number) {
    const s = p.state;
    const n = s.tune.stones;
    if (id < 0) return;
    if (id < n) {
      if (s.phase === 'answer' && !s.tune.rhythm && id === lastStone && clock - lastTap < 0.12) return;
      music.strike(id);
      if (s.phase !== 'answer') {
        // Keep only distinct right stones of the next beat during the last note.
        if (s.phase === 'listen' && s.time >= (s.length - 1) * period(s)
          && !early.some(e => e.id === id) && answer(s, s.count).some(x => x === id && x !== s.half)) {
          early.push({ id, at: clock });
        }
        return;
      }
      answerWith(id);
      return;
    }
    if (s.phase !== 'answer') return;
    if (id === n+1) {
      const ids = hint(s);
      ids.forEach(music.strike);
      say(names(ids),t.buttons[1]);
      hintTicks = 32;
      ctx.did?.('help');
      return;
    }
    if (id === n+2) lastStone = -1;
    p.state = id === n ? replay(s, s.slower, true) : undo(s);
    say();
    keep();
  }
  return {
    status, written:signal(true), score, chapter, saves, progress, outcome,
    fit(shape) { p.layout = layout(shape); camera = cameraFor(p.layout); },
    field:() => p.layout.field,
    target3d(rect) {
      const id = [0,2,5].find(i => target(layout(),i).y === rect.y);
      return id === undefined ? null : target(p.layout,id);
    },
    input(event) {
      if (outcome.value || event.type === 'swipe' || event.phase !== 'down') return;
      if (event.type === 'pointer') {
        p.focus = -1;
        press(pick(p.layout,p.state,still,event.x,event.y));
        return;
      }
      if (event.action === 'secondary') press(p.state.tune.stones+2);
      else if (event.action === 'primary') {
        if (p.focus < 0) p.focus = navigate(p.state,-1,'right');
        press(p.focus);
      } else {
        p.focus = navigate(p.state,p.focus,event.action);
        say(names([p.focus]));
      }
    },
    update(dt) {
      if (outcome.value) return;
      clock += dt;
      const before = p.state;
      const call = music.step();
      if (hintTicks > 0 && --hintTicks === 0) say();
      if (call.length) say(`${Math.floor(p.state.time / period(p.state))+1} · ${names(call)}`);
      else if (before.phase !== p.state.phase || onBeat(before) !== onBeat(p.state)) {
        say(p.focus >= 0 ? names([p.focus]) : '');
        keep();
        if (p.state.phase === 'answer' && early.length) {
          const taps = early;
          early = [];
          for (const { id, at } of taps) {
            if (p.state.phase !== 'answer') break;
            answerWith(id, at);
          }
        }
      }
    },
    render(r) { still = r.reducedMotion; draw(r,p,!solid); },
    render3d:solid ? r => drawPool(r,camera,p) : undefined,
    dispose() {},
  };
}
const game: GameModule = {
  meta, create, scene:SceneRenderer,
  kept: value => value === 'done' ? t.end : '',
  cover: { box, area: { x:0, y:68, size:336 }, play({ wait }) { wait(2.55); } },
};
export default game;
