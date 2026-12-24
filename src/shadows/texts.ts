import { spoken } from '../core/i18n';
import type { Side } from './shadow';

/** What a thing alone fills of the shape. */
const part = (share: number, words: readonly [string, string, string, string, string]) => words[share < 0.05 ? 0 : share < 0.3 ? 1 : share < 0.45 ? 2 : share < 0.6 ? 3 : 4];
const size = (at: number, words: readonly [string, string, string, string, string]) => words[Math.round(at * 4)];

const sidesFr = { left: 'à gauche', right: 'à droite', top: 'en haut', bottom: 'en bas' };
const sidesEn = { left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' };

const fr = {
  lamp: 'La lampe',
  near: 'Tout près : grandes ombres',
  away: 'Loin : petites ombres',
  far: (at: number) => size(at, ['tout près, ombres très grandes', 'près, ombres grandes', 'au milieu, ombres moyennes', 'loin, ombres petites', 'très loin, ombres très petites']),
  thing: (face: string, at: number, share: number) =>
    `${face}, ombre ${size(at, ['très grande', 'grande', 'moyenne', 'petite', 'très petite'])}, elle couvre ${part(share, ['presque rien', 'un petit morceau', 'un tiers', 'la moitié', 'la plus grande partie'])} de la forme`,
  fills: (share: number, empty: Side | null, beyond: Side | null) =>
    `Forme remplie à ${share} %.${empty && empty === beyond ? ` L’ombre n’est pas à sa place ${sidesFr[empty]}.` : `${empty ? ` Il manque de l’ombre ${sidesFr[empty]}.` : ''}${beyond ? ` L’ombre dépasse ${sidesFr[beyond]}.` : ''}`}`,
  found: (shape: string) => `La forme est remplie : c’est ${shape} !`,
};
const en: typeof fr = {
  lamp: 'The lamp',
  near: 'Very near: large shadows',
  away: 'Far: small shadows',
  far: (at) => size(at, ['very near, very large shadows', 'near, large shadows', 'half way, middling shadows', 'far, small shadows', 'very far, very small shadows']),
  thing: (face, at, share) =>
    `${face}, ${size(at, ['very large', 'large', 'middling', 'small', 'very small'])} shadow, it covers ${part(share, ['almost nothing', 'a small piece', 'a third', 'half', 'most'])} of the shape`,
  fills: (share, empty, beyond) =>
    `The shape is ${share}% filled.${empty && empty === beyond ? ` The shadow is out of place ${sidesEn[empty]}.` : `${empty ? ` Some shadow is missing ${sidesEn[empty]}.` : ''}${beyond ? ` The shadow goes past it ${sidesEn[beyond]}.` : ''}`}`,
  found: (shape) => `The shape is filled: it is ${shape}!`,
};
export const texts = spoken({ fr, en });
