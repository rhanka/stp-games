import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createSession } from '../core/session';
import { followPosition } from './followPosition';
import { createSaved } from './saved';

for (const clearEmptySave of [undefined, true] as const) {
  it('only drops an empty position on request, clearEmptySave ' + clearEmptySave, () => {
    const saves = signal('');
    const module: GameModule = {
      meta: { id: 'board', title: '', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 } },
      clearEmptySave,
      create: () => ({
        status: signal(''), score: signal(null), outcome: signal(null), saves,
        input() {}, update() {}, render() {}, dispose() {},
      }),
    };
    const store = createSaved(() => { throw new Error('memory only'); });
    const session = createSession(module);
    const stop = followPosition(session, module, store);
    session.start({});
    saves.value = 'stroke';
    expect(store.of('board').round?.position).toBe('stroke');
    saves.value = '';
    expect(store.of('board').round?.position).toBe(clearEmptySave ? undefined : 'stroke');
    stop();
    session.stop();
  });
}
