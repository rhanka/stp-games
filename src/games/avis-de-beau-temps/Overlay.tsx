/** The old map, and the clear sheet that slides and turns over it. When the lighthouse and the rock of both fall together, the sheet lies as it should. */
import { useRef } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import { type AskProps, say } from '../../narrative/parts';
import './overlay.css';

const fr = { left: 'Vers la gauche', right: 'Vers la droite', up: 'Vers le haut', down: 'Vers le bas', turn: 'Tourner la feuille' };
const en: typeof fr = { left: 'To the left', right: 'To the right', up: 'Up', down: 'Down', turn: 'Turn the sheet' };
const texts = spoken({ fr, en });

/** Units of the map for one notch, and where the sheet fits: the answer of the scenario, which round.test.ts compares with this. */
export const FIT = { glisse: 5, monte: 2, tourne: 1 };
const [ACROSS, DOWN] = [11, 9];

const House = ({ x, y }: { x: number; y: number }) => <path d={`M${x - 4} ${y}v-5h-1.500l5.500-4.500 5.500 4.500h-1.500v5z`} />;
const Lighthouse = () => <path d="M77 57l1.500-11h3l1.500 11zM78 46v-3h4v3zM77 43h6l-3-3z" />;
const Rock = () => <path d="M106 58l3-6 4-2 5 8z" />;

export function Overlay({ table, act, ask, answer, change, nameOf }: AskProps) {
  const grip = useRef<{ x: number; y: number } | null>(null);
  const optionsOf = (id: string) => ask.slots.find((slot) => slot.id === id)!.options!;
  const at = (id: string) => optionsOf(id).indexOf(answer[id]);
  /** What the finger has done before the page is drawn again. */
  const now = useRef(answer);
  now.current = answer;
  const move = (id: string, by: number) => {
    const all = optionsOf(id);
    const here = all.indexOf(now.current[id]) + by;
    const next = id === 'tourne' ? (here + all.length) % all.length : Math.min(all.length - 1, Math.max(0, here));
    if (all[next] === now.current[id]) return;
    now.current = { ...now.current, [id]: all[next] };
    change(now.current);
    act(() => table.sound(id === 'tourne' ? 'flip' : 'tap'));
  };
  const [x, y, turns] = [(at('glisse') + 1 - FIT.glisse) * ACROSS, (at('monte') + 1 - FIT.monte) * DOWN, at('tourne') - FIT.tourne];
  const button = (label: string, path: string, id: string, by: number) => (
    <button type="button" class="n-button" aria-label={label} onClick={() => move(id, by)}><svg class="n-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg></button>
  );
  return (
    <div class="n-overlay">
      <svg
        viewBox="0 0 130 72"
        aria-hidden="true"
        onPointerDown={(event) => {
          grip.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!grip.current) return;
          const unit = event.currentTarget.getBoundingClientRect().width / 130;
          const [dx, dy] = [Math.trunc((event.clientX - grip.current.x) / (ACROSS * unit)), Math.trunc((event.clientY - grip.current.y) / (DOWN * unit))];
          if (dx) move('glisse', dx);
          if (dy) move('monte', dy);
          grip.current = { x: grip.current.x + dx * ACROSS * unit, y: grip.current.y + dy * DOWN * unit };
        }}
        onPointerUp={() => { grip.current = null; }}
        onPointerCancel={() => { grip.current = null; }}
      >
        <rect class="n-sea" width="130" height="72" />
        <path class="n-land" d="M62 0h36l6 22-6 22-14 18-8-2-12-18-9-22z" />
        <g class="n-old"><House x={67} y={16} /><House x={74} y={25} /><House x={67} y={34} /><Lighthouse /><Rock /></g>
        <g class="n-clear" transform={`translate(${x} ${y}) rotate(${turns * 90} 84 36)`}>
          <rect x="50" y="4" width="68" height="64" rx="1" />
          <path d="M62 4l-7 16 9 22 12 18 8 2 14-18 6-22-5-18" />
          <House x={92} y={18} /><House x={97} y={28} /><House x={91} y={37} /><Lighthouse /><Rock />
        </g>
      </svg>
      <p class="visually-hidden" role="status">{ask.slots.map((slot) => `${say(slot.label!)} : ${nameOf(answer[slot.id])}`).join(', ')}</p>
      <div class="n-moves">
        {button(texts.left, 'M15 5l-7 7 7 7', 'glisse', -1)}
        {button(texts.right, 'M9 5l7 7-7 7', 'glisse', 1)}
        {button(texts.up, 'M5 15l7-7 7 7', 'monte', -1)}
        {button(texts.down, 'M5 9l7 7 7-7', 'monte', 1)}
        {button(texts.turn, 'M19 12a7 7 0 1 1-2.500-5.400M17 2.500v4.500h-4.500', 'tourne', 1)}
      </div>
    </div>
  );
}
