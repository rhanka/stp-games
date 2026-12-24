/** One round: who plays, the walk of a helper, the wind, and the end. */
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameShape, GameView, InputEvent, Outcome, Rect, Renderer, Renderer3D } from '../../core/contract';
import { isSettled } from '../../gl3d/board/camera';
import { BLANKET, FOLDED, LEVELS, type Level, type LevelName, NONE, ROWS, type Sky, type Turn, TOYS, play, read, rowOf, slackOf, startSky, urgent, workOf, written } from './rules';
import { type Helper, LINE, type Place, SIZE, type Shown, centreOf, placeOf } from './scene';
import { texts } from './texts';
import { drawFlat } from './view2d';
import { createView3D } from './view3d';
import { taskOf } from './voice';

/** Seconds: a helper goes there and back, the wind blows, and what is seen of the end. */
const WALK = 1.1;
const BLOW = 0.7;
const END = 2.6;
/** Without a gesture for so long, the row that needs help shines. */
const HELP_AFTER = 9;
const POKED = 0.6;
/** Where the helpers wait. */
const HOME = 4;
const ALL = [0, 1, 2, 3];

const smooth = (at: number) => at * at * (3 - 2 * at);

export class Rain implements GameInstance {
  readonly status = signal('');
  readonly hint = signal('');
  readonly score = signal<number | null>(null);
  readonly outcome = signal<Outcome | null>(null);
  readonly tension = signal(0);
  readonly saves = signal('');
  readonly view: GameView;

  private readonly level: Level;
  private readonly players: number;
  private sky: Sky;
  /** What has come in, in this order. */
  private home: string[] = [];
  /** The turn that is being shown. */
  private walk: { readonly from: Sky; readonly place: number; readonly turn: Turn; time: number } | null = null;
  private ended: { readonly rained: readonly number[]; readonly end: 'won' | 'lost'; time: number } | null = null;
  private repaired = '';
  private idle = 0;
  private time = 0;
  /** A cloud that was touched, and for how long still. */
  private poked = { row: -1, left: 0 };
  /** Since it began to rain on an empty row. */
  private readonly watered = [Infinity, Infinity, Infinity, Infinity];
  private aimed: number | null = null;
  private pressed: number | null = null;
  private reducedMotion = false;
  private spot: Place = placeOf();
  private readonly solid;
  private readonly touch = { x: 0, y: 0 };

  constructor(private readonly ctx: GameContext) {
    const { niveau, enfants, vue } = ctx.options;
    this.level = LEVELS[niveau as LevelName];
    this.players = Number(enfants);
    const kept = ctx.prepared ? read(ctx.prepared, this.level) : null;
    if (ctx.prepared && !kept) this.repaired = texts.damaged;
    this.sky = kept ?? startSky(ctx.random, this.level);
    if (kept) {
      // The line does not say what has come in: one of each, in turn.
      const missing = kept.things.filter((thing) => thing === NONE).length;
      this.home = Array.from({ length: missing }, (_, i) => TOYS[i % TOYS.length]);
      this.saves.value = ctx.prepared!;
    }
    this.solid = createView3D(this.spot, () => this.shown());
    const { camera } = this.solid;
    if (vue === '2d') camera.show('2d', true);
    this.view = {
      shown: camera.shown,
      moved: camera.moved,
      turn: (event) => {
        if (event.phase === 'down') this.letGo();
        camera.turn(event);
      },
      show: (view) => {
        this.letGo();
        camera.show(view, true);
      },
    };
    this.tell();
  }

  private get ready(): boolean {
    return !this.walk && !this.ended;
  }

  private get helper(): number {
    return this.sky.turns % this.players;
  }

  task() {
    return taskOf(this.sky, this.helper, this.ended?.end ?? null);
  }

  private tell(): void {
    const { ended } = this;
    this.status.value = ended ? (ended.end === 'won' ? texts.saved : texts.wet) : this.repaired || texts.turn(texts.names[this.helper]);
    const worst = Math.min(...ALL.filter((row) => workOf(this.sky, row) > 0).map((row) => slackOf(this.sky, this.level, row)));
    this.tension.value = ended ? 1 : Math.max(0, Math.min(1, (this.level.full - worst) / this.level.full));
  }

  /** A helper goes to a thing. Everything is decided now, and shown little by little. */
  private bring(place: number): void {
    const { sky, ctx } = this;
    if (!this.ready || sky.things[place] === NONE) return;
    const turn = play(sky, place, this.level, ctx.random);
    this.walk = { from: sky, place, turn, time: 0 };
    this.idle = 0;
    this.repaired = '';
    this.hint.value = '';
    // An end is not kept: the page forgets the round then.
    if (!turn.end) this.saves.value = written(turn.sky);
    const later = this.reducedMotion ? 0 : 1;
    ctx.sound?.('hop');
    ctx.sound?.('pickup', later * (WALK / 2));
    if (sky.wind.length > 0 && turn.end !== 'won') ctx.sound?.('gust', later * WALK);
    if (turn.rained.length > 0) ctx.sound?.('splash', later * (WALK + BLOW));
    ctx.did?.('bring');
    if (sky.wind.includes(rowOf(place))) ctx.did?.('under');
    if (this.reducedMotion) this.arrive();
  }

  private arrive(): void {
    const { from, place, turn } = this.walk!;
    // A finger that is still down was there for the child before.
    this.letGo();
    this.walk = null;
    const thing = from.things[place];
    if (thing !== BLANKET) this.home.push(thing);
    this.sky = turn.sky;
    if (turn.end) {
      this.ended = { rained: turn.rained, end: turn.end, time: 0 };
      if (turn.end === 'won') {
        this.ctx.sound?.('bell');
        this.ctx.did?.('won');
      }
    } else for (const row of turn.rained) this.watered[row] = 0;
    this.tell();
  }

  // Input --------------------------------------------------------------------------------------------------------

  private letGo(): void {
    if (this.pressed !== null) this.aimed = null;
    this.pressed = null;
  }

  private get in3D(): boolean {
    return this.solid.camera.shown.peek() !== '2d';
  }

  /** What is under a finger: 0 to 3 for a cloud, 4 to 15 for the place of a thing, -1 for nothing. */
  private under(x: number, y: number): number {
    const { touch } = this;
    if (this.in3D) {
      const cloud = this.solid.cloudAt(x, y);
      if (cloud >= 0) return cloud;
      if (!this.solid.flatten(x, y, touch)) return -1;
    } else [touch.x, touch.y] = [x, y];
    const { layout } = this.spot;
    const [column, line] = [Math.round((touch.x - layout.x) / layout.across), Math.round((touch.y - layout.y) / layout.cell)];
    return column < 0 || column >= ROWS || line < 0 || line > 3 ? -1 : line * ROWS + column;
  }

  private isThing(at: number): boolean {
    return at >= ROWS && this.sky.things[at - ROWS] !== NONE;
  }

  input(event: InputEvent): void {
    if (this.outcome.value) return;
    if (this.solid.input(event, (x, y) => !(this.ready && this.isThing(this.under(x, y))))) {
      this.letGo();
      return;
    }
    if (event.type === 'action' && event.phase === 'down') this.act(event.action);
    if (event.type !== 'pointer') return;
    const { phase, x, y } = event;
    if (phase === 'cancel') {
      this.letGo();
      return;
    }
    const at = this.under(x, y);
    if (phase === 'down') {
      this.pressed = this.ready || at < ROWS ? at : null;
      if (at >= 0 && at < ROWS) {
        this.poked = { row: at, left: POKED };
        this.ctx.sound?.('pop');
      }
    }
    if (this.pressed === null) return;
    this.aimed = this.ready && this.pressed >= ROWS && this.isThing(at) ? at - ROWS : null;
    if (phase !== 'up') return;
    const { aimed, pressed } = this;
    this.letGo();
    // A small finger slips: where it ends counts, if it began on the grass.
    if (aimed !== null && pressed >= ROWS) this.bring(aimed);
  }

  private act(action: Action): void {
    if (action === 'secondary') return;
    const left = ALL.concat(4, 5, 6, 7, 8, 9, 10, 11).filter((place) => this.isThing(place + ROWS));
    if (left.length === 0) return;
    if (this.aimed === null || !left.includes(this.aimed)) {
      const from = this.aimed ?? 5;
      const far = (place: number) => Math.abs(rowOf(place) - rowOf(from)) + Math.abs(LINE(place) - LINE(from));
      this.aimed = left.reduce((best, place) => (far(place) < far(best) ? place : best));
      return;
    }
    if (action === 'primary') {
      this.bring(this.aimed);
      return;
    }
    const step = this.solid.step(action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0);
    let [nearest, shortest] = [this.aimed, Infinity];
    for (const place of left) {
      const [right, near] = [rowOf(place) - rowOf(this.aimed), LINE(place) - LINE(this.aimed)];
      const along = right * step.columns + near * step.rows;
      const far = along + 3 * (Math.abs(right * step.rows) + Math.abs(near * step.columns));
      if (along > 0 && far < shortest) [nearest, shortest] = [place, far];
    }
    this.aimed = nearest;
  }

  // Time and drawing ---------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (this.outcome.value) return;
    this.time += dt;
    this.solid.update(dt, this.reducedMotion);
    this.poked.left -= dt;
    for (const row of ALL) this.watered[row] += dt;
    const { walk, ended } = this;
    if (walk) {
      walk.time += dt;
      const blows = walk.from.wind.length > 0 && walk.turn.end !== 'won';
      if (this.reducedMotion || walk.time >= WALK + (blows ? BLOW : 0)) this.arrive();
      return;
    }
    if (ended) {
      ended.time += dt;
      if (ended.time >= END && isSettled(this.solid.camera, ended.time - END)) this.outcome.value = { result: ended.end, message: texts[ended.end] };
      return;
    }
    this.idle += dt;
    if (this.idle >= HELP_AFTER && !this.hint.value) this.hint.value = texts.help;
  }

  private helpers(): Helper[] {
    const { walk, ended, players } = this;
    const step = walk && Math.min(1, walk.time / WALK);
    const plays = walk ? walk.from.turns % players : this.helper;
    return Array.from({ length: players }, (_, kind): Helper => {
      const column = ((kind + 0.5) * ROWS) / players - 0.5;
      const dances = ended && !this.reducedMotion ? 0.22 * Math.abs(Math.sin(ended.time * 5 + kind)) : 0;
      const wait = { kind, column, line: HOME, up: dances, carries: '', plays: !ended && kind === plays, leaves: false };
      if (!walk || step === null || kind !== plays || step >= 1) return wait;
      const [to, line] = [rowOf(walk.place), LINE(walk.place) + 0.3];
      const leaves = step < 0.5;
      const way = smooth(leaves ? step * 2 : 2 - step * 2);
      const thing = walk.from.things[walk.place];
      return {
        ...wait, leaves, column: column + (to - column) * way, line: HOME + (line - HOME) * way, up: 0.12 * Math.abs(Math.sin(step * Math.PI * 6)),
        carries: leaves || thing === BLANKET ? '' : thing,
      };
    });
  }

  shown(): Shown {
    const { walk, ended, level, reducedMotion } = this;
    const sky = walk ? walk.from : this.sky;
    const blown = walk ? Math.max(0, Math.min(1, (walk.time - WALK) / BLOW)) : 0;
    const wind = ended ? [] : sky.wind;
    const taken = walk && walk.time >= WALK / 2 ? walk.place : -1;
    return {
      things: sky.things.map((thing, place) => (place !== taken ? thing : thing === BLANKET ? FOLDED : NONE)),
      clouds: sky.clouds.map((drops, row) => drops + (walk && walk.turn.end !== 'won' && wind.includes(row) ? smooth(blown) : 0)),
      full: level.full,
      wind,
      sway: ALL.map((row) => {
        if (reducedMotion) return 0;
        const poke = this.poked.row === row && this.poked.left > 0 ? 0.1 * Math.sin(this.poked.left * 30) * (this.poked.left / POKED) : 0;
        return poke + (wind.includes(row) ? (0.035 + 0.04 * blown) * Math.sin(this.time * 16 + row) : 0.02 * Math.sin(this.time * 0.9 + row * 2));
      }),
      rain: ALL.map((row) => {
        if (ended) return ended.end === 'won' || ended.rained.includes(row) ? Math.min(1, ended.time * 2) : 0;
        // The flowers have drunk: the cloud over an empty row keeps a light rain.
        return sky.clouds[row] >= level.full ? Math.max(0.35, 1 - this.watered[row] / 4) : 0;
      }),
      helpers: this.helpers(),
      home: this.home,
      aimed: this.aimed,
      helped: this.ready && this.idle >= HELP_AFTER ? urgent(sky, level) : -1,
      won: ended?.end === 'won',
      time: reducedMotion ? 0 : this.time,
    };
  }

  render(r: Renderer): void {
    ({ reducedMotion: this.reducedMotion } = r);
    const { ink } = this.solid.camera;
    if (ink <= 0) return;
    if (ink < 1) r.opacity(ink);
    drawFlat(r, this.spot.layout, this.shown());
    if (ink < 1) r.opacity(1);
  }

  render3d(r3: Renderer3D): void {
    ({ reducedMotion: this.reducedMotion } = r3);
    this.solid.draw(r3);
  }

  target3d(target: Rect): Rect {
    return this.in3D ? this.solid.seen(target) : target;
  }

  fit(shape: GameShape): void {
    this.letGo();
    this.spot = placeOf(shape);
    this.solid.fit(this.spot);
  }

  field(): readonly number[] {
    if (this.in3D) return this.solid.outline();
    const { layout } = this.spot;
    const [from, to] = [centreOf(layout, -0.5, -0.5), centreOf(layout, SIZE.columns - 0.5, SIZE.rows - 0.5)];
    return [from.x, from.y, to.x, from.y, to.x, to.y, from.x, to.y];
  }

  /** Where a thing is seen now, for the tests. */
  centre(place: number): { x: number; y: number } {
    return this.in3D ? this.solid.centre(place) : centreOf(this.spot.layout, rowOf(place), LINE(place));
  }

  dispose(): void {}
}
