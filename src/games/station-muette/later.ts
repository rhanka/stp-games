/** The end of the chapter. */
import { bend, blend, faded, glow, grain, ink, oval, planks, shadeDown, strand, vignette, WORLD } from '../../narrative/paint';
import type { Later } from '../../narrative/game';
import type { Picture } from '../../narrative/picture';
import { DARK, LAMP, sea, sky } from './pictures';

const WIDE = WORLD.right - WORLD.left;
const [BLACK, OAK, WALL] = [ink('#17171b'), ink('#6b4626'), ink('#262b32')];

const appel: Picture = {
  draw(r, { time }) {
    // The window of the workshop, wide open on the moon and the sea; then the wall around it.
    sky(r, 118, time);
    glow(r, 246, 44, 80, ink('#cfe0ee'), 0.4);
    r.circle(246, 44, 13, ink('#eef2ee'));
    sea(r, 116, time, 246);
    shadeDown(r, WORLD.left, 158, WIDE, WORLD.bottom - 158, [[0, WALL], [1, DARK]], 20);
    r.rect(WORLD.left, WORLD.top, 178 - WORLD.left, 240, WALL);
    r.rect(322, WORLD.top, WORLD.right - 322, 240, WALL);
    r.rect(178, WORLD.top, 144, 84, WALL);
    for (let i = 0; i < 60; i++) r.rect(WORLD.left + grain(i, 2) * WIDE, WORLD.top + Math.floor(grain(i, 3) * 13) * 7 + (i % 2) * 118, 26, 0.8, faded(DARK, 0.3));
    r.rect(178, 14, 144, 146, OAK, { stroke: 6 });
    r.line(250, 14, 250, 160, 4, OAK);
    r.line(178, 88, 322, 88, 4, OAK);
    planks(r, WORLD.left, 168, WIDE, WORLD.bottom - 168, blend(OAK, DARK, 0.3), 5);
    r.rect(WORLD.left, 164, WIDE, 6, blend(OAK, LAMP, 0.25));
    glow(r, 100, 120, 150, LAMP, 0.55);
    // The telephone, and its handset on the bench beside it.
    oval(r, 96, 176, 60, 6, faded(DARK, 0.6));
    r.poly([50, 174, 142, 174, 132, 128, 120, 118, 72, 118, 60, 128], BLACK);
    r.poly([60, 130, 72, 120, 120, 120, 132, 130, 128, 130, 118, 123, 74, 123, 64, 130], blend(BLACK, LAMP, 0.35));
    r.rect(80, 146, 32, 14, ink('#c89c52'), { radius: 2 });
    for (const x of [78, 114]) {
      r.rect(x - 1.6, 104, 3.2, 15, ink('#c89c52'));
      strand(r, bend([x - 8, 100], [x, 110], [x + 8, 100], 8), 3, ink('#c89c52'));
    }
    strand(r, [[136, 146], [148, 146], [148, 132], [158, 132]], 3.4, ink('#b8bcc2'));
    strand(r, bend([54, 170], [20, 190], [176, 196], 16), 2.4, blend(BLACK, LAMP, 0.12));
    strand(r, bend([182, 192], [216, 170], [250, 192], 12), 9, BLACK);
    strand(r, bend([184, 189], [216, 168], [248, 189], 12), 2, blend(BLACK, LAMP, 0.4));
    oval(r, 180, 196, 13, 8, BLACK, -0.3);
    oval(r, 253, 196, 13, 8, BLACK, 0.3);
    // The voice, as rings that go out of the earpiece.
    for (let i = 0; i < 3; i++) {
      const share = (time * 0.4 + i / 3) % 1;
      r.circle(180, 192, 14 + share * 26, faded(LAMP, 0.5 * (1 - share)), { stroke: 1.4 });
    }
    vignette(r, DARK, 0.6);
  },
};

const later: Later = { appel };
export default later;
