import { expect, it } from 'vitest';
import { type Bundle, findLater, findPacks, findScene } from './packs';

it('keeps the host, styles and turntable with only the games that display them', () => {
  const path = (name: string) => 'assets/' + name + '-abcdefgh.js';
  const host = path('showcase'), style = 'assets/showcase-abcdefgh.css', rig = path('turntable'), scene = path('scene');
  const bundle: Bundle = {
    [path('home')]: { type: 'chunk', isEntry: true, dynamicImports: [host,path('one'),path('two')] },
    [path('one')]: { type: 'chunk', facadeModuleId: '/src/games/one/index.ts', imports: [scene,rig] },
    [path('two')]: { type: 'chunk', facadeModuleId: '/src/games/two/index.ts', imports: [scene] },
    [scene]: { type: 'chunk', moduleIds: ['/src/gl3d/renderer.ts'] },
    [rig]: { type: 'chunk', moduleIds: ['/src/gl3d/turntable.ts'] },
    [style]: { type: 'asset' },
    [host]: { type: 'chunk', facadeModuleId: '/src/shell/Showcase.tsx', imports: [rig],
      viteMetadata: { importedCss: new Set([style]), importedAssets: new Set() } },
  };
  const packs = findPacks(bundle, [{ id: 'one', showcase: { option: 'piece' } }, { id: 'two' }]);
  expect(findLater(bundle, packs)).toEqual([]);
  expect(findLater(bundle, findPacks(bundle, [{ id: 'one' }, { id: 'two' }]))).toEqual([]);
  expect(findScene(bundle)).toEqual([scene]);
  expect(packs.get('one')).toEqual([rig,style,host,scene,path('one')]);
  expect(packs.get('two')).toEqual([scene,path('two')]);
});
