// The person of this window, and the referee that it speaks to, come from the address: `?channel=…&me=…`.
import { pagesWith } from '../DuoPage';
import { playersIn } from './windows';

const query = new URLSearchParams(location.search);
export const pageOf = pagesWith(playersIn(query.get('channel') ?? '', query.get('me') ?? '', document.querySelector<HTMLMetaElement>('meta[name="rules"]')?.content ?? ''));
