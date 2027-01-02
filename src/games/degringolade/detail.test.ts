import { expect, it } from 'vitest';
import { createCity, SHARE } from '../../cities/city';
import { advance, createTestContext, testTheme } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { MODEL_FLOATS, Scene } from '../../gl3d/scene';
import { sceneStats } from '../../gl3d/testing';
import { detail } from './detail/load';
import game from './index';
import { assemble, type Sections, unpack } from './parts/streets/layout';
import { streets, type Sites } from './parts/streets/part';
import { reviewSites } from './preview';
import { localReview } from './review/local';
import { createStreetRace, section } from './testStreets';
import { buildTrack } from './track';

const view = { width: 412, height: 915 };

for (const id of ['etoile', 'opera'] as const) {
  const name = `paris-${id}` as const;
  const base = await section(name + '-sites') as Sites;
  const packet = assemble(await Promise.all([section(name + '-0'), section(name + '-1')]) as Sections);
  const detailed = await detail(id, base);
  const part = streets(name, packet, undefined, detailed);
  const track = buildTrack(part.circuit);

  it(id + ' only loads the requested local study and retains both control views', async () => {
    let loaded = 0;
    const local = (query: string) => localReview(query).sites(name, base, () => {
      loaded++;
      return import('./detail/load');
    });
    expect(await local('')).toBe(base);
    expect(game.meta.weight ?? 'light').toBe('light');
    expect(localReview('paris=' + id).drawing).toBe(name);
    expect(await local('paris=' + (id === 'etoile' ? 'opera' : 'etoile'))).toBe(base);
    for (const mode of ['A', 'B']) expect(await local('paris=' + id + '&facade=' + mode)).toBe(base);
    expect(loaded).toBe(0);
    const study = await local('paris=' + id);
    expect(loaded).toBe(1);
    expect(study.house).toBeDefined();
    expect(study.paving?.(id === 'etoile' ? 550 : 1200)).toBe(id === 'etoile' ? 'fan' : 'square');
  });

  if (id === 'opera') it('ties the exterior shell to the two mapped galleries along Rivoli', () => {
    const { houses } = unpack(packet);
    const palace = houses[229];
    expect(detailed.envelope).toBeDefined();
    expect(palace.height).toBe(28);
    expect(palace.rings[0].slice(176,179)).toEqual([[36,278.9],[97,308.8],[222,370]]);
  });

  if (id === 'etoile') it('keeps window courses on Marceau, Serbie and both sides of the junction with George V', () => {
    const { houses } = unpack(packet);
    const rows = Object.entries(detailed.grids!);
    expect(rows.map(([, g]) => g[1]).sort((a,b) => a-b)).toEqual([6,6,8,9,10,12]);
    for (const [i, [height, levels, base, , ...edges]] of rows) {
      const house = houses[Number(i)];
      expect(height).toBeLessThan(35);
      expect((height-base)/(levels-1)).toBeGreaterThan(2.5);
      expect(detailed.frontage!(Number(i), house)).toBeDefined();
      for (let j=0; j<edges.length; j+=2) {
        expect(house.rings[0][edges[j]]).toBeDefined();
        expect(edges[j+1]).toBeGreaterThan(0);
      }
      if (levels===12) expect(edges).toEqual([9,9,8,1,7,1,5,1,4,1,3,12]);
    }
  });

  if (id === 'etoile') it('loads the George V entrance when passing its court, even looking sideways', () => {
    const fronts: number[] = [];
    const study = streets(name, packet, undefined, { ...detailed, house(_site, i, b) {
      const p = detailed.frontage?.(i, b);
      if (p && Math.hypot(p[0] - 428.35, p[1] - 579.65) < 1) fronts.push(i);
    } });
    const city = createCity(study.place, study.theme, track);
    city.build(Math.floor(1875 * city.count / track.length), 3);
    expect(fronts).toHaveLength(1);
  });

  if (id === 'opera') it('keeps the exit road ahead of the driver after turning at Garnier', () => {
    const city = createCity(part.place, part.theme, track);
    const scene = new Scene({ view, theme: testTheme, level: 'high', reducedMotion: false });
    scene.begin(createPerspectiveCamera(scene, { distance: 9 }));
    // Chase-camera position in the turn at 803 m. The four nearest
    // districts all belong to or overlap the opposite approach.
    const heading = 162.58 * Math.PI / 180;
    city.draw(scene, { x: -5.26, z: -544.21, lookX: Math.sin(heading), lookZ: -Math.cos(heading), wide: .82 }, 803, false);
    const blocks = scene.batches.filter(b => b.count && String(b.state).startsWith('streetsDetail-'))
      .map(b => Number(String(b.state).split('-').at(-1)) >> 3);
    for (const s of [803, 838]) expect(blocks).toContain(Math.floor(s * city.count / track.length));
  });

  it(id + ' attaches only the matching drawing and preserves the undecorated survey', async () => {
    expect(await reviewSites(name, base)).toBe(base);
    expect(await detail('missing', base)).toBe(base);
    expect(base.house).toBeUndefined();
    expect(detailed.house).toBeDefined();
    expect(detailed.houses).toBe(unpack(packet).houses.length);
    expect(detailed.sites[0].draw).not.toBe(base.sites[0].draw);
    expect(() => streets(name, packet, undefined, { ...detailed, houses: -1 })).toThrow(/does not match/);
    expect(part.theme.id).toBe('streetsDetail');
  });

  it(id + ' shows one sector of the second row across every district boundary', () => {
    const sectors = detailed.skyline ?? [];
    expect(sectors.length).toBeGreaterThan(1);
    const spans = sectors.flatMap(s => s.spans ?? []);
    expect(spans[0][0]).toBe(0);
    expect(spans.at(-1)![1]).toBeCloseTo(track.length, 5);
    for (let s = 0; s < track.length; s++) {
      if (spans.filter(([a,b]) => a <= s && s <= b).length !== 1) throw Error('Bad horizon at ' + s);
    }
    expect(base.skyline).toBeUndefined();
  });

  it(id + ' instances rows of street furniture and culls them outside the view', () => {
    const scene = new Scene({ view, theme: testTheme, level: 'high', reducedMotion: false });
    const camera = createPerspectiveCamera(scene, { distance: 9 });
    const s = id === 'etoile' ? 1060 : 1193;
    const eye = { x: track.x[s], z: track.z[s], lookX: track.wayX[s], lookZ: track.wayZ[s], wide: .86 };
    const render = () => {
      scene.reset();
      scene.begin(camera);
      part.theme.air!(scene, eye);
      return scene.batches.filter(b => b.count && b.shape === 'still');
    };
    const batches = render();
    expect(batches.some(b => b.count >= 3)).toBe(true);
    expect(batches.every(b => b.model && b.model.indices.length > 0)).toBe(true);
    expect(sceneStats(scene).triangles).toBeLessThanOrEqual(2300 + 84);
    eye.x += 3000;
    expect(render()).toHaveLength(0);
  });

  it(id + ' builds finite vertices in every district and level of detail', () => {
    const city = createCity(part.place, part.theme, track);
    let high = 0, low = 0;
    for (let i = 0; i < city.count; i++) for (const tier of [0, 1, 2, 3] as const) {
      const { model } = city.build(i, tier);
      // Positions are float32. The two normals and the colour are raw byte
      // vectors (opaque white has a NaN bit pattern if read as float32).
      const { vertices, indices } = model, halves = new Uint16Array(vertices.buffer, vertices.byteOffset, vertices.length * 2);
      const bytes = new Uint8Array(vertices.buffer, vertices.byteOffset, vertices.byteLength);
      expect(vertices.length % MODEL_FLOATS).toBe(0);
      expect(indices.every(v => v < vertices.length / MODEL_FLOATS)).toBe(true);
      for (let p = 0; p < vertices.length; p += MODEL_FLOATS) {
        for (let j = p; j < p + 3; j++) if (!Number.isFinite(vertices[j])) throw Error('Non-finite coordinate');
        if (bytes[p * 4 + 23] !== 255) throw Error('Non-opaque masonry');
        for (let j = p * 2 + 12; j < (p + MODEL_FLOATS) * 2; j++) {
          if ((halves[j] & 0x7c00) === 0x7c00) throw Error('Non-finite material or texture coordinate');
        }
      }
      if (tier === 0) low += model.indices.length;
      if (tier === 3) high += model.indices.length;
    }
    expect(high).toBeGreaterThan(low);
  });

  for (const level of ['high', 'medium', 'low', 'plain'] as const) {
    it(id + ' fits the city budget every five metres in both directions at ' + level, () => {
      const city = createCity(part.place, part.theme, track);
      const scene = new Scene({ view, theme: testTheme, level, reducedMotion: false });
      const camera = createPerspectiveCamera(scene, { distance: 9 });
      let peak = 0, calls = 0, station = 0;
      for (let s = 0; s < track.length; s += 5) for (const sign of [-1, 1]) {
        scene.reset();
        scene.begin(camera);
        city.draw(scene, { x: track.x[s], z: track.z[s], lookX: sign * track.wayX[s], lookZ: sign * track.wayZ[s], wide: .82 }, s, false);
        const { triangles, drawCalls } = sceneStats(scene);
        if (triangles > peak) { peak = triangles; station = s }
        calls = Math.max(calls, drawCalls);
      }
      console.info(id, level, { peak, station, calls });
      expect(peak).toBeLessThanOrEqual(SHARE[level]);
      expect(calls).toBeLessThanOrEqual(25);
    });
    it(id + ' completes a race with the full grid at ' + level, () => {
      const ctx = createTestContext({ seed: 2, meta: game.meta });
      const race = createStreetRace({ ...ctx, options: { ...ctx.options, circuit: name, tours: '1' }, part });
      const scene = new Scene({ view, theme: testTheme, level, reducedMotion: false });
      let peak = 0, calls = 0;
      try {
        for (let i = 0; i < 180 && !race.outcome.value; i++) {
          scene.reset();
          race.render3d!(scene);
          const { triangles, drawCalls } = sceneStats(scene);
          peak = Math.max(peak, triangles);
          calls = Math.max(calls, drawCalls);
          advance(race, 1);
        }
        console.info('race', id, level, { peak, calls });
        expect(race.outcome.value?.result).toBe('finished');
        expect(peak).toBeLessThanOrEqual(level === 'high' ? 100_000 : level === 'medium' ? 60_000 : 35_000);
        expect(calls).toBeLessThanOrEqual(40);
      } finally { race.dispose?.() }
    });
  }
}
