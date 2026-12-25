import { expect, it } from 'vitest';
import * as packs from './packs';

const bundle: packs.Bundle = {
  stage: { type: 'chunk', facadeModuleId: '/src/shell/Showcase.tsx', imports: ['shell', 'rig'],
    viteMetadata: { importedCss: new Set(['style']), importedAssets: new Set() } },
  rig: { type: 'chunk', moduleIds: ['/src/gl3d/turntable.ts'] },
  style: { type: 'asset' },
  shell: { type: 'chunk', isEntry: true },
};

it('counts the stage, turntable and style once together and still inside the game', () => {
  const files = ['stage', 'rig', 'style'];
  function check(style: number, game = 25000) {
    return packs.checkBudgets(1, [{ id: 'race', showcase: {} }], new Map([['race', [...files, 'race']]]),
      new Map([['stage', 9000], ['rig', 4000], ['style', style], ['race', game]]),
      [], [], undefined, [], undefined, [], undefined, undefined, [], [], { showcase: files });
  }
  expect(check(2000)).toContain('15.0 / 15 kB');
  expect(check(2000)).toContain('40.0 / 40 kB');
  expect(() => check(2001, 0)).toThrow('showcase: 15001 bytes');
  expect(() => check(2000, 25001)).toThrow('race (light)');
  expect(packs.findShowcase(bundle).sort()).toEqual(files.sort());
});
