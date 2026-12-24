/** The place of a story where things lie under a lamp. Each part that the hand touches is a step of the place, so that the round, its hints and its proofs know it as any other. */
import { useEffect, useState } from 'preact/hooks';
import { type BenchLook, TOP, turned } from '../../bench/bench';
import { View } from '../../bench/View';
import { spoken } from '../../core/i18n';
import type { BenchThing } from '../format';
import { type BenchProps, say } from '../parts';
import { holds, type Offer, offers, shownOf, truths } from '../rules';
import { texts } from '../texts';
import './bench.css';

const words = {
  faces: [{ fr: 'Face avant', en: 'Front' }, { fr: 'Côté droit', en: 'Right side' }, { fr: 'Face arrière', en: 'Back' }, { fr: 'Côté gauche', en: 'Left side' }, { fr: 'Dessus', en: 'Top' }],
  left: { fr: 'Tourner à gauche', en: 'Turn left' }, right: { fr: 'Tourner à droite', en: 'Turn right' },
  turn: { fr: 'L’objet, à tourner avec les flèches', en: 'The object: turn it with the arrows' }, things: { fr: 'Les objets de l’établi', en: 'The objects on the bench' },
  seen: { fr: 'Ce qui se touche', en: 'What can be touched' }, coming: { fr: 'L’établi s’éclaire…', en: 'The bench lights up…' }, failed: { fr: 'L’image n’est pas venue. Les mots suffisent.', en: 'The picture has not come. The words are enough.' },
};

/** The steps on this face that are there now. */
export const offersOn = (all: readonly Offer[], { on }: BenchThing, face: number, has: (id: string) => boolean) =>
  all.filter(({ step: { id } }) => on[id]?.face === face && !(on[id].until && has(id) && has(on[id].until!)));

/** `looks`: the things of each bench, in a file of their own, by place. */
export const benchOf = (looks: Readonly<Record<string, () => Promise<{ look: BenchLook }>>>) => {
  const come = new Map<string, BenchLook>();
  return function Bench({ table, act, open, Told }: BenchProps) {
    const { play: { value: play }, hand: { value: hand }, drafts } = table;
    const [look, setLook] = useState<BenchLook | null | undefined>(come.get(play.at));
    useEffect(() => {
      if (look) return;
      looks[play.at]().then((file) => {
        come.set(play.at, file.look);
        setLook(file.look);
      }, () => setLook(null));
    }, []);
    const key = `bench ${play.at}`;
    const all = truths(play);
    const has = (id: string) => all.has(id);
    const things = table.scenario.play!.benches![play.at].filter(({ needs }) => holds(needs, all));
    /** The bench is found again as it was left. */
    const [at, setAt] = useState(() => ({ thing: drafts.get(key)?.thing ?? things[0].id, face: Number(drafts.get(key)?.face ?? 0) }));
    const thing = things.find(({ id }) => id === at.thing) ?? things[0];
    const { face } = at;
    const here = offersOn(offers(play), thing, face, has);
    const show = (next: Partial<typeof at>) => act(() => {
      const to = { ...at, ...next };
      drafts.set(key, { thing: to.thing, face: String(to.face) });
      setAt(to);
      // The words of the face take the place of the last answer.
      table.said.value = { kind: 'scene', paragraphs: [], gained: [], penalty: 0, turn: table.said.peek().turn + 1 };
      table.sound('move');
    });
    const touch = (offer: Offer) => open(offer.step.id, () => table.touch(offer));
    const name = spoken(words.faces[face]);
    const top = () => show({ face: face === TOP ? 0 : TOP });
    return (
      <>
        {look && (
          <View
            look={look} thing={thing.id} face={face} has={has} spots={here.map(({ step }) => step.id)} label={spoken(words.turn)}
            onFace={(next) => show({ face: next })}
            onSpot={(id) => touch(here.find(({ step }) => step.id === id)!)}
            onKey={(by) => (typeof by === 'number' ? show({ face: turned(face, by) }) : (by === 'up') !== (face === TOP) && top())}
          />
        )}
        <div class="g-bench">
          <div class="g-bench-things" role="group" aria-label={spoken(words.things)}>
            {things.map(({ id, name: called }) => <button key={id} type="button" aria-pressed={id === thing.id} onClick={() => id !== thing.id && show({ thing: id, face: 0 })}>{say(called)}</button>)}
          </div>
          <div class="g-bench-turn">
            <button type="button" aria-label={spoken(words.left)} onClick={() => show({ face: turned(face, -1) })}>‹</button>
            <strong>{name}</strong>
            <button type="button" aria-label={spoken(words.right)} onClick={() => show({ face: turned(face, 1) })}>›</button>
            <button type="button" onClick={top}>{spoken(words.faces[face === TOP ? 0 : TOP])}</button>
          </div>
          <Told table={table} page={shownOf(thing.faces[face], all)} />
          {look === undefined && <p class="n-hint" role="status">{spoken(words.coming)}</p>}
          {look === null && <p class="n-hint" role="status">{spoken(words.failed)}</p>}
          <ul class="n-steps" aria-label={spoken(words.seen)}>
            {here.map((offer) => (
              <li key={offer.step.id}>
                <button type="button" data-id={offer.step.id} class={`n-step n-${offer.state}${hand && offer.state === 'open' && offer.step.uses ? ' n-waits' : ''}`} onClick={() => touch(offer)}>
                  <i class="n-dot" aria-hidden="true" />
                  <span class="n-label">{say(offer.step.label)}{offer.state !== 'open' && <span class="visually-hidden"> ({offer.state === 'done' ? texts.done : texts.locked})</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  };
};
