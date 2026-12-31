import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frenchFaults } from '../../../core/testing';
import alpineLater from '../later';
import createBosses from './bossesPart';
import createCombe from '../parts/combe';
import createPark from './parkPart';
import * as bossesStory from '../stories/bosses';
import * as combeStory from '../stories/combe';
import * as parkStory from '../stories/park';
import * as mainTexts from '../texts';
import { COMBE_COURSE } from './course';
import { MOGULS_COURSE } from './mogulsCourse';
import { scoreBosses } from './mogulsRules';
import { PARK_COURSE } from './parkCourse';
import { scorePark } from './parkRules';
import { DT, start } from './rules';
import { setAlpineLater } from './run';
import { scoreCombe } from './score';

beforeAll(() => setAlpineLater(alpineLater));
afterAll(() => setAlpineLater(undefined));

describe('scoring, stars and bilingual lessons (E + G)', () => {
  it('scores park by tricks, moguls by line+air+time, and combe by line+time+tricks with first star for any careful finish', () => {
    const baseCombe = start('skis', COMBE_COURSE);
    const carefulCombe = scoreCombe({ ...baseCombe, trickScore: 0, falls: 0 }, 118);
    const fastTrickyCombe = scoreCombe({ ...baseCombe, trickScore: 3_500, falls: 0 }, 78);
    expect(carefulCombe.stars).toBeGreaterThanOrEqual(1);
    expect(fastTrickyCombe.stars).toBe(3);
    expect(fastTrickyCombe.total).toBeGreaterThan(carefulCombe.total);
    expect(fastTrickyCombe.breakdown.tricks).toBe(3_500);
    expect(fastTrickyCombe.breakdown.line).toBeGreaterThan(0);
    expect(fastTrickyCombe.breakdown.time).toBeGreaterThan(0);
    // Keep the coded Combe star thresholds (7,800 for 2 stars, 11,000 for 3 stars).
    expect(scoreCombe({ ...baseCombe, trickScore: 0, falls: 0 }, 110).stars).toBe(2); // 3,300 + 4,500 = 7,800
    expect(scoreCombe({ ...baseCombe, trickScore: 0, falls: 0 }, 111).stars).toBe(1); // 3,230 + 4,500 = 7,730
    expect(scoreCombe({ ...baseCombe, trickScore: 1_100, falls: 0 }, 80).stars).toBe(3); // 5,400 + 4,500 + 1,100 = 11,000
    expect(scoreCombe({ ...baseCombe, trickScore: 1_099, falls: 0 }, 80).stars).toBe(2); // 10,999

    const basePark = start('board', PARK_COURSE);
    const carefulPark = scorePark({ ...basePark, trickScore: 0, falls: 0 });
    const midPark = scorePark({ ...basePark, trickScore: 4_000, falls: 1 });
    const proPark = scorePark({ ...basePark, trickScore: 8_500, falls: 0 });
    expect(carefulPark.total).toBe(0);
    expect(carefulPark.stars).toBe(1);
    expect(midPark.stars).toBe(2);
    expect(proPark.stars).toBe(3);

    const baseBosses = start('skis', MOGULS_COURSE);
    const carefulBosses = scoreBosses({ ...baseBosses, mogulsAbsorbed: 10, mogulsBucked: 2, mogulLineTicks: 800, mogulFieldTicks: 1000, trickScore: 0, falls: 0 }, 56);
    const proBosses = scoreBosses({ ...baseBosses, mogulsAbsorbed: 24, mogulsBucked: 0, mogulLineTicks: 1000, mogulFieldTicks: 1000, trickScore: 2_500, falls: 0 }, 45);
    expect(carefulBosses.stars).toBeGreaterThanOrEqual(1);
    expect(proBosses.stars).toBe(3);
    expect(proBosses.total).toBeGreaterThan(carefulBosses.total);
    expect(proBosses.breakdown.air).toBe(2_500);
    expect(proBosses.breakdown.line).toBeGreaterThan(4_000);
    expect(proBosses.breakdown.time).toBeGreaterThan(2_000);
  });

  it('completes every short lesson action for Combe, Snowpark and Les Bosses', () => {
    // Combe: steer, jump, trick
    const didCombe: string[] = [];
    const cSteer = createCombe({ options: { vue: '2d', materiel: 'skis' }, prepared: 'lesson:steer', random: () => 0, did: (a) => didCombe.push(a) });
    cSteer.input({ type: 'action', action: 'right', phase: 'down' });
    for (let i = 0; i < 12; i++) cSteer.update(DT);
    expect(didCombe).toContain('turned');
    cSteer.dispose();

    const cJump = createCombe({ options: { vue: '2d', materiel: 'skis' }, prepared: 'lesson:jump', random: () => 0, did: (a) => didCombe.push(a) });
    cJump.input({ type: 'action', action: 'down', phase: 'down' });
    for (let i = 0; i < 20; i++) cJump.update(DT);
    cJump.input({ type: 'action', action: 'down', phase: 'up' });
    cJump.update(DT);
    expect(didCombe).toContain('jumped');
    cJump.dispose();

    const cTrick = createCombe({ options: { vue: '2d', materiel: 'board' }, prepared: 'lesson:trick', random: () => 0, did: (a) => didCombe.push(a) });
    cTrick.input({ type: 'action', action: 'right', phase: 'down' });
    for (let i = 0; i < 20; i++) cTrick.update(DT);
    expect(didCombe).toContain('tricked');
    cTrick.dispose();

    // Park: rail lesson completes when riding onto the box
    const didPark: string[] = [];
    const pRail = createPark({ options: { vue: '2d', materiel: 'board' }, prepared: 'lesson:rail', random: () => 0, did: (a) => didPark.push(a) });
    for (let i = 0; i < 120 && !didPark.includes('railed'); i++) pRail.update(DT);
    expect(didPark).toContain('railed');
    pRail.dispose();

    // Bosses: absorb lesson completes when holding over bumps
    const didBosses: string[] = [];
    const bAbsorb = createBosses({ options: { vue: '2d', materiel: 'skis' }, prepared: 'lesson:absorb', random: () => 0, did: (a) => didBosses.push(a) });
    bAbsorb.input({ type: 'action', action: 'down', phase: 'down' });
    for (let i = 0; i < 120 && !didBosses.includes('absorbed'); i++) bAbsorb.update(DT);
    expect(didBosses).toContain('absorbed');
    bAbsorb.dispose();
  });

  it('updates running score mid-run on the Bowl and restarts a lesson that reaches the finish', () => {
    // Mid-run running score on the Bowl after landing a trick
    const bowl = createCombe({ options: { vue: '2d', materiel: 'board' }, random: () => 0 });
    bowl.input({ type: 'action', action: 'down', phase: 'down' });
    for (let i = 0; i < 20; i++) bowl.update(DT);
    bowl.input({ type: 'action', action: 'down', phase: 'up' });
    bowl.update(DT); // flat-snow pop
    bowl.input({ type: 'action', action: 'primary', phase: 'down' });
    for (let i = 0; i < 55; i++) bowl.update(DT); // hold nose grab and land
    bowl.input({ type: 'action', action: 'primary', phase: 'up' });
    expect(bowl.outcome.value).toBeNull();
    expect(bowl.score.value).toBeGreaterThan(0);
    bowl.dispose();

    // A lesson that rides to the bottom without the asked gesture restarts instead of freezing
    const did: string[] = [];
    const lesson = createCombe({ options: { vue: '2d', materiel: 'skis' }, prepared: 'lesson:steer', random: () => 0, did: (a) => did.push(a) });
    for (let i = 0; i < 10_000; i++) lesson.update(DT);
    expect(lesson.outcome.value).toBeNull();
    expect(did).not.toContain('turned');
    // After reaching the bottom and restarting, steering still registers (not frozen at finished)
    lesson.input({ type: 'action', action: 'right', phase: 'down' });
    for (let i = 0; i < 15; i++) lesson.update(DT);
    expect(did).toContain('turned');
    lesson.dispose();
  });

  it('keeps all teen texts and short lessons under 60 chars, bilingual, out of base texts, and free of French faults', () => {
    expect('rules' in mainTexts.fr.alpine).toBe(false);
    expect('combeLesson' in mainTexts.fr.alpine).toBe(false);
    for (const lesson of [combeStory.fr.lesson, parkStory.fr.lesson, bossesStory.fr.lesson]) {
      for (const step of lesson) {
        expect([...step.text].length, step.text).toBeLessThanOrEqual(60);
        if (step.keys) expect([...step.keys].length, step.keys).toBeLessThanOrEqual(60);
      }
    }
    for (const lesson of [combeStory.en.lesson, parkStory.en.lesson, bossesStory.en.lesson]) {
      for (const step of lesson) {
        expect([...step.text].length, step.text).toBeLessThanOrEqual(60);
        if (step.keys) expect([...step.keys].length, step.keys).toBeLessThanOrEqual(60);
      }
    }
    expect(frenchFaults([
      mainTexts.fr,
      combeStory.fr, combeStory.fr.falls(1), combeStory.fr.falls(3),
      parkStory.fr, parkStory.fr.falls(1), parkStory.fr.falls(3),
      bossesStory.fr, bossesStory.fr.falls(1), bossesStory.fr.falls(3),
    ])).toEqual([]);
  });
});
