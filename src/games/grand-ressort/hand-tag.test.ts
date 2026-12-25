import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import module from './index';

const WAYS = {"engine":"0.2.97","calme":"r6 rj26 r21 rj26 r21 rj26 r19 rj2 r18 rj2 r25 rj26 r24 rj26 r13 rj26 r11 rj26 r46 rj9 r27 rj26 r15 rj2 r25 rj26 r15 rj9 r27 rj26 r24 rj26 r21 rj26 r27 rj26 r47 rj26 r21 rj2 r25 rj26 r29 rj26 r12 rj26 r37 rj26 r23 rj2 r55 rj26 r32 rj26 r16","normal":"r28 rj26 r24 rj26 r21 rj9 r21 rj26 r15 rj20 n5 rj26 r19 rj26 r42 lj9 l20 r6 rj26 r20 rj9 r20 rj26 r7 rj26 r7 rj26 r7 rj26 r18 rj20 n12 rj26 r36 rj26 r27 rj26 r20 rj2 r15 rj26 r18 rj26 r19 rj9 r44 rj26 r56 rj26 r20 rj26 r29","vif":"r14 rj26 r24 rj26 r52 rj26 r13 nj14 rj12 r9 rj9 r6 rj26 r43 rj9 r21 rj2 r18 rj9 r15 rj9 r21 rj26 r7 rj26 r18 rj2 r24 rj26 r24 nj14 rj12 r26 rj26 r18 rj9 r16 rj9 r16 rj26 r19 rj26 r75 rj9 r13 rj9 r19 rj26 r30"} as Record<string, string>;
const OLD: string[] = ["1 horloge calme -1 96 115 0 0 0100000000000000000000000000000","1 horloge normal -1 98 64 0 0 1000000000000000000000000000000","1 horloge normal -1 97 100 0 0 1100000000000000000000000000000","1 horloge vif -1 96 56 0 0 1000000000000000000000000000000","1 horloge vif -1 94 89 0 0 1100000000000000000000000000000","1 horloge calme 2 94 145 0 0 0110000000000000000000000000000","1 horloge calme 8 87 385 0 0 0110011010000000000000000000000","1 horloge calme 15 100 616 0 0 0110011010011101000000000000000","1 horloge calme 22 94 836 0 0 0110011010011101101000100000000","1 horloge calme 26 87 1068 0 0 0110011010011101101000110110000","1 horloge normal 2 95 125 0 0 1110000000000000000000000000000","1 horloge vif 2 93 112 0 0 1110000000000000000000000000000"];
it('the version of 0.2.102 writes these rounds itself, and reads them', () => {
  const out: string[] = [];
  for (const allure of ['calme', 'normal', 'vif']) {
    const game = module.create(createTestContext({ meta: module.meta, options: { niveau: 'horloge', allure, vue: '2d' } }));
    const now: Record<string, boolean> = {};
    for (const word of WAYS[allure].split(' ')) {
      const [, way, jump, , count] = /^([rln])(j?)(d?)(\d+)$/.exec(word)!;
      for (const [action, is] of [['right', way === 'r'], ['left', way === 'l'], ['up', !!jump]] as const) if (!!now[action] !== is) { now[action] = is; game.input({ type: 'action', action, phase: is ? 'down' : 'up' }); }
      for (let i = 0; i < Number(count); i++) { game.update(1 / 60); if (out.at(-1) !== game.saves!.value) out.push(game.saves!.value); }
    }
  }
  console.log('TAG', OLD.map((one) => out.includes(one)).join(' '));
  for (const one of OLD) expect(out).toContain(one);
});
