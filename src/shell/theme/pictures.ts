/**
 * The address of every painted picture, by the name of its file: `box-echecs`, `place-table-dark`. Described in docs/design/PICTURES.md.
 * A script apart: catalogue/pictures.ts asks for it once the page has started, so that none of this weighs on the first display.
 */
const files = import.meta.glob<string>('./pictures/*.webp', { query: '?url', import: 'default', eager: true });

export default Object.fromEntries(Object.entries(files).map(([path, address]) => [path.slice('./pictures/'.length, -'.webp'.length), address]));
