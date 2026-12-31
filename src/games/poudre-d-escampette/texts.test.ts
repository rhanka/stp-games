import { expect, it } from 'vitest';
import { frenchFaults } from '../../core/testing';
import * as modes from './stories/classic';
import type { RunId } from './runs';

it('speaks the French of the site in its parts, and as much in English', () => {
  const { fr, en } = modes;
  const said = (texts: typeof fr) => [
    texts, texts.best('61,2 s', '58,0 s'), texts.goal('58,0 s'), texts.arrived('61,2 s', 2), texts.opened(texts.runs.mur[0]), texts.slower('58,0 s'), texts.fewer(12), texts.doors(3, 12), texts.day.tried('61,2 s'), texts.day.row(3),
    texts.day.late(4), texts.day.first('61,2 s', 3), texts.day.again('61,2 s', '60,0 s'), texts.free.best(900), texts.free.done(texts.free.goals.far(400)), texts.free.caught('900 m'), texts.free.reached(2),
    ...Object.values(texts.free.goals).map((goal) => goal(3)), ...Object.values(texts.free.left).map((left) => left(1, 3)),
  ];
  expect(frenchFaults(said(fr))).toEqual([]);
  expect(said(en).length).toBe(said(fr).length);
  for (const id of Object.keys(fr.runs) as RunId[]) expect(fr.runs[id]).not.toEqual(en.runs[id]);
});
