import type { Course } from './parts/streets/course';
import star from './parts/paris-etoile';
import palace from './parts/paris-opera';
import islands from './parts/paris-iles';
import hill from './parts/paris-montmartre';
import dome from './parts/paris-invalides';

const files = import.meta.glob('./parts/paris-*-*.ts', { import: 'default' });
export const section = (name: string) => files['./parts/' + name + '.ts']();
async function open(course: Course) {
  const part = await course.prepare(section);
  if (!part) throw new Error('Incomplete course');
  return part;
}
export const [etoile, opera, iles, montmartre, invalides] = await Promise.all([star, palace, islands, hill, dome].map(open));
