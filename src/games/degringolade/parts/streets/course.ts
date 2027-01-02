import { reviewSites, streetDrawing } from '../../preview';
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
  const [drawing] = await Promise.all([streetDrawing(id), prepareSheet()]);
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
      const sites = drawing ? drawing.star(base) : await reviewSites(id, base);
      await sites.prepare?.();
      return ready ??= streets(id, assemble(sections as Sections), undefined, sites);
    },
  };
}
