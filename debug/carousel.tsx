import { render } from 'preact';
import { useRef } from 'preact/hooks';
import '@sentropic/design-system-themes/css/sent-tech.css';
import { Carousel } from '../src/carousel/Carousel';
import type { CarouselItem } from '../src/carousel/Carousel';
import './carousel-fixture.css';

const query = new URLSearchParams(location.search);
const count = Number(query.get('items')) || 8;
const theme = query.get('theme') === 'dark' ? 'dark' : 'light';
document.documentElement.dataset.colorMode = theme;
document.documentElement.dir = query.get('dir') === 'rtl' ? 'rtl' : 'ltr';

const names = ['Ardoise', 'Aurore', 'Brume', 'Cèdre', 'Dune', 'Écume', 'Fougère', 'Givre'];
const items: CarouselItem[] = names.slice(0, count).map((label, index) => {
  const locked = count === 5 && index === 2;
  return {
    id: label,
    label,
    lockedReason: locked ? 'Accès réservé' : undefined,
    content: (
      <div class="sample">
        <h2>{label}</h2>
        <button type="button" disabled={locked} onClick={() => { main.dataset.confirmed = label; }}>Valider</button>
      </div>
    ),
  };
});

const main = document.querySelector('main')!;

function draw(canvas: HTMLCanvasElement, value: number) {
  const context = canvas.getContext('2d')!;
  canvas.dataset.position = String(value);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = devicePixelRatio;
  const pixelsWide = Math.round(width * ratio);
  const pixelsHigh = Math.round(height * ratio);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }

  const tokens = getComputedStyle(document.documentElement);
  const logical = value / Math.max(1, items.length - 1);
  const fraction = document.documentElement.dir === 'rtl' ? 1 - logical : logical;
  const x = width * (0.12 + fraction * 0.76);
  const y = height * 0.33;
  const radius = Math.min(width, height) * 0.09;

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.strokeStyle = tokens.getPropertyValue('--st-semantic-border-strong');
  context.beginPath();
  context.moveTo(width * 0.12, y);
  context.lineTo(width * 0.88, y);
  context.stroke();
  context.fillStyle = tokens.getPropertyValue('--st-semantic-border-interactive');
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function Example() {
  const canvas = useRef<HTMLCanvasElement>(null);
  return <>
    <h1>Nuancier</h1>
    <Carousel
      label="Nuances"
      items={items}
      index={Number(query.get('index') ?? 1)}
      loop={query.has('loop')}
      background={<canvas ref={canvas} />}
      onPosition={(position) => {
        if (canvas.current) draw(canvas.current, position);
      }}
      onSettle={(index) => {
        main.dataset.index = String(index);
        main.dataset.settled = [main.dataset.settled, String(index)].filter(Boolean).join(',');
      }}
    />
  </>;
}

render(<Example />, main);
const surface = main.querySelector('canvas')!;
new ResizeObserver(() => draw(surface, Number(surface.dataset.position ?? 0))).observe(surface);
