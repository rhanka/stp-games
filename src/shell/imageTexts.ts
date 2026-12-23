/** Every text of the choice of the pictures, in French and in English with the same keys. */
import { spoken } from '../core/i18n';

export const fr = { title: 'Image', auto: 'Auto', belle: 'Belle', fluide: 'Fluide' };
export const en: typeof fr = { title: 'Pictures', auto: 'Auto', belle: 'Beautiful', fluide: 'Smooth' };

export const texts = spoken({ fr, en });
