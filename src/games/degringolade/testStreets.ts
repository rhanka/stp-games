import type { Course } from './parts/streets/course';
import star from './parts/paris-etoile';
import palace from './review/paris-opera';
import islands from './review/paris-iles';
import hill from './review/paris-montmartre';
import dome from './review/paris-invalides';

const files = import.meta.glob(['./parts/paris-*-*.ts', './review/paris-*-*.ts'], { import: 'default' });
export const section = (name: string) => (files['./parts/' + name + '.ts'] ?? files['./review/' + name + '.ts'])();
async function open(course: Course) {
  const part = await course.prepare(section);
  if (!part) throw new Error('Incomplete course');
  return part;
}
export const [etoile, opera, iles, montmartre, invalides] = await Promise.all([star, palace, islands, hill, dome].map(open));
