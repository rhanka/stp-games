import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { contrast, mix } from '../../gl/color';
import { BRASS, IVORY } from '../../gl/ivory';
import type { Color } from '../../gl/types';
import type { Controls } from './controls';
import { createEffects } from './effects';
import { createHud, hudColors } from './hud';
import { BUTTON, GAUGE, VIEW } from './layout';
import { createGame, createHelm, lineUse } from './rules';
import { fr } from './texts';

const WHITE: Color = [1, 1, 1, 1];
const BLACK: Color = [0, 0, 0, 1];
const idle = { helm: createHelm(), touch: null, pressed: false, input() {} } satisfies Controls;

describe.each([['day', testTheme], ['evening', darkTestTheme]] as const)('panels by %s', (light, theme) => {
  const colors = hudColors(theme);
  const stage = () => {
    const game = createGame({ random: createRandom(5), level: 'moyen', trip: 'large' });
    game.phase = 'play';
    game.crystals.length = game.comets.length = 0;
    const fx = createEffects(game);
    const hud = createHud(game, fx, fr);
    const draw = (pressed = false) => {
      const r = Object.assign(createRecordingRenderer(VIEW), { theme });
      hud.draw(r, { ...idle, pressed }, false, (x, y) => ({ x, y }));
      return r.calls;
    };
    return { game, draw };
  };
  /** Each writing with the last full face laid under its middle; a face that lets the sky through counts with the worst sky. */
  const writings = (calls: ReturnType<ReturnType<typeof stage>['draw']>) => {
    const faces: { x: number; y: number; width: number; height: number; color: Color }[] = [];
    return calls.flatMap((call) => {
      if (call.method === 'rect' && !call.args[5]?.stroke) {
        const [x, y, width, height, color] = call.args;
        faces.push({ x, y, width, height, color });
      }
      if (call.method !== 'text') return [];
      const [text, x, y, , ink] = call.args;
      const face = faces.findLast((each) => x >= each.x && x <= each.x + each.width && y >= each.y && y <= each.y + each.height);
      expect(face, text).toBeDefined();
      const { color } = face!;
      const least = Math.min(...[WHITE, BLACK].map((sky) => contrast(ink, mix(sky, [color[0], color[1], color[2], 1], color[3]))));
      return [{ text, least }];
    });
  };

  it('are of the ivory, the wood and the brass of the theme', () => {
    const { ring, text, edge } = IVORY[light];
    expect([colors.ring, colors.ink, colors.wood, colors.brassDeep]).toEqual([ring, text, edge, BRASS[light].edge]);
    const calls = stage().draw();
    const grounds = calls.flatMap((call) => (call.method === 'rect' && !call.args[5]?.stroke && call.args[2] >= 100 ? [call.args[4]] : []));
    expect(grounds).toEqual([colors.ivory, colors.ivory, colors.ivory]);
    // Nothing of the old white look is left: no colour comes from the theme of the page.
    const old = new Set<unknown>([theme.raised, theme.inverse, theme.accent, theme.accentText, theme.text, theme.borderStrong, ...theme.pieces]);
    expect(calls.flatMap(({ args }) => args as unknown[]).filter((arg) => old.has(arg))).toEqual([]);
  });

  it('write what can be read, in every state of the button and over any sky', () => {
    const { game, draw } = stage();
    const seen = new Set<string>();
    const check = (pressed = false) => {
      for (const { text, least } of writings(draw(pressed))) {
        seen.add(text);
        expect(least, text).toBeGreaterThanOrEqual(4.5);
      }
    };
    check();
    check(true);
    const { ship } = game;
    game.comets.push({ id: 99, x: ship.x + 1, y: ship.y, vx: 0, vy: 0, kind: 'ice', size: 1, hits: 1, age: 9, calm: 0, entering: false });
    expect(lineUse(game)).toBe('grab');
    check();
    check(true);
    for (const phase of ['clear', 'winning', 'losing'] as const) {
      game.phase = phase;
      check();
      expect(seen).toContain(fr.banners[phase]);
    }
    for (const text of [fr.shield, fr.hull, fr.line, fr.grab, '1/5']) expect(seen).toContain(text);
  });

  it('show their shapes: at least 3 between two parts that mean something', () => {
    const { ivory, ring, ink, wood, brass, brassDeep } = colors;
    for (const [name, a, b] of [
      ['ring, crystal to find, plate lost, shield down', ring, ivory], ['outline of a crystal, of a plate, of the shield', ink, ivory],
      ['tick of the shield', ink, brass], ['crystal on the line, shield that comes back', brassDeep, ivory], ['edge of the button', brassDeep, brass],
    ] as const) expect(contrast(a, b), name).toBeGreaterThanOrEqual(3);
    // A plate of wood is told from a lost one by its outline and its face.
    expect(contrast(wood, ivory)).toBeGreaterThanOrEqual(2.5);
  });

  it('tell a whole plate, a shield and a crystal from a missing one without the colour alone', () => {
    const { game, draw } = stage();
    /** Where things are drawn, whatever their colours. */
    const shapes = () => JSON.stringify(draw().map(({ method, args }) => [method, ...(args as unknown[]).map((arg) => (Array.isArray(arg) && arg.length === 4 ? 0 : arg))]));
    const seen = new Set([shapes()]);
    game.brought = 1;
    seen.add(shapes());
    game.ship.hull--;
    seen.add(shapes());
    game.ship.shield = false;
    game.ship.recharge = game.rules.recharge / 2;
    seen.add(shapes());
    expect(seen.size).toBe(4);
  });

  it('stay in their boxes, the button up or down', () => {
    const { draw } = stage();
    for (const pressed of [false, true]) for (const call of draw(pressed)) {
      if (call.method !== 'rect') continue;
      const [x, y, width, height] = call.args;
      if (y < GAUGE.y) continue;
      const box = x >= BUTTON.x ? BUTTON : GAUGE;
      expect(x >= box.x && y >= box.y && x + width <= box.x + box.width && y + height <= box.y + box.height).toBe(true);
    }
  });
});
