/**
 * The address of every painted picture, by the name of its file: `box-echecs`, `place-table-dark`. Described in docs/design/PICTURES.md.
 * A picture with letters on it has a second one for English, `box-solitaire-en`, which takes the name of the first.
 * A script apart: catalogue/pictures.ts asks for it once the page has started, so that none of this weighs on the first display.
 */
import { language } from '../../core/i18n';
import './posters.css';

const files = import.meta.glob<string>('./pictures/*.webp', { query: '?url', import: 'default', eager: true });

const addresses = Object.fromEntries(Object.entries(files).map(([path, address]) => [path.slice('./pictures/'.length, -'.webp'.length), address]));

export default Object.fromEntries(Object.entries(addresses).map(([name, address]) => [name, addresses[`${name}-${language}`] ?? address]));
