import { ETOILE, review, reviewSites } from '../../preview';
import { star } from '../../detail/public';
import type { Part } from '../../world';
import { assemble, type Sections } from './layout';
import { streets, type Sites } from './part';
import { prepareSheet } from './surfaces';

export interface Course {
  readonly ready?: Part;
  prepare(read: (name: string) => Promise<unknown>): Promise<Part | undefined>;
}

// The chooser opens every section through the same checked loader as the
// other races. A failed download leaves the course unbuilt for the retry.
export async function course(id: `paris-${string}`, count: number): Promise<Course> {
  await prepareSheet();
  let ready: Part | undefined;
  return {
    get ready() { return ready },
    async prepare(read) {
      if (ready) return ready;
      const sections: unknown[] = [];
      for (let i = 0; i < count; i++) {
        const data = await read(id + '-' + i);
        if (data === undefined) return;
        sections.push(data);
      }
      const base = await read(id + '-sites') as Sites | undefined;
      if (!base) return;
      const sites = await reviewSites(id, base);
      await sites.prepare?.();
      if (ready) return ready;
      const packet = assemble(sections as Sections);
      const plain = streets(id, packet, undefined, sites);
      if (id === ETOILE && review?.etoile === undefined && !review?.drawing) {
        // Ask only on an actual start. Failed optional files stay retryable
        // on the next race, independently of the four required sections.
        let pending: Promise<Part | undefined> | undefined;
        const load = async () => {
          const drawing = await star(base, read);
          if (!drawing) return;
          await drawing.prepare?.();
          const view = streets(id, packet, undefined, drawing);
          return ready = { ...view, circuit: plain.circuit };
        };
        plain.refine = () => pending ??= load().catch(() => undefined).finally(() => { pending = undefined; });
      }
      return ready = plain;
    },
  };
}
