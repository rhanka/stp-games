import { expect, it, vi } from 'vitest';
import { Mason } from '../../cities/mason';
import { course } from './parts/streets/course';
import { texture } from './parts/streets/surfaces';
import { ETOILE } from './preview';
import { section } from './testStreets';

it('uses one bitmap as the renderer cache key for the plain grid, detailed streets and rematches', async () => {
  const transfer = vi.fn(() => ({ width: 1024, height: 1024 }));
  const gradient = { addColorStop() {} };
  const brush = new Proxy({ createLinearGradient: () => gradient }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() { return brush; }
    transferToImageBitmap = transfer;
  });
  const atlas = () => {
    const m = new Mason();
    m.face([1,1,1], [0,1,0], [0,0,0], [1,0,0], [1,0,1], [0,0,1]);
    texture(m, 1, 1, 126, 126);
    return m.model().atlas;
  };
  try {
    const choice = await course(ETOILE, 2);
    const plain = (await choice.prepare(section))!;
    const original = atlas();
    expect(original).toBeDefined();
    expect((await plain.refine!())?.circuit).toBe(plain.circuit);
    for (let i = 0; i < 10; i++) {
      await choice.prepare(section);
      expect(atlas()).toBe(original);
    }
    expect(transfer).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});
