import { spoken } from '../core/i18n';
import type { Side } from './shadow';

// Each text will be recorded: whole sentences, one after the other, the one with a number alone.

/** What a thing alone fills of the shape. */
const part = (share: number, words: readonly [string, string, string, string, string]) => words[share < 0.05 ? 0 : share < 0.3 ? 1 : share < 0.45 ? 2 : share < 0.6 ? 3 : 4];
const size = (at: number, words: readonly [string, string, string, string, string]) => words[Math.round(at * 4)];

const sidesFr = { left: 'à gauche', right: 'à droite', top: 'en haut', bottom: 'en bas' };
const sidesEn = { left: 'on the left', right: 'on the right', top: 'at the top', bottom: 'at the bottom' };

const fr = {
  lamp: 'La lampe',
  near: 'Tout près : grandes ombres',
  away: 'Loin : petites ombres',
  far: (at: number) => size(at, ['Tout près. Ombres très grandes.', 'Près. Ombres grandes.', 'Au milieu. Ombres moyennes.', 'Loin. Ombres petites.', 'Très loin. Ombres très petites.']),
  thing: (face: string, at: number, share: number) =>
    `${face}. Ombre ${size(at, ['très grande', 'grande', 'moyenne', 'petite', 'très petite'])}. Elle couvre ${part(share, ['presque rien', 'un petit morceau', 'un tiers', 'la moitié', 'la plus grande partie'])} de la forme.`,
  fills: (share: number, empty: Side | null, beyond: Side | null) =>
    `Forme remplie à ${share} %.${empty && empty === beyond ? ` L’ombre n’est pas à sa place ${sidesFr[empty]}.` : `${empty ? ` Il manque de l’ombre ${sidesFr[empty]}.` : ''}${beyond ? ` L’ombre dépasse ${sidesFr[beyond]}.` : ''}`}`,
  found: (shape: string) => `La forme est remplie. C’est ${shape} !`,
};
const en: typeof fr = {
  lamp: 'The lamp',
  near: 'Very near: large shadows',
  away: 'Far: small shadows',
  far: (at) => size(at, ['Very near. Very large shadows.', 'Near. Large shadows.', 'Half way. Middling shadows.', 'Far. Small shadows.', 'Very far. Very small shadows.']),
  thing: (face, at, share) =>
    `${face}. ${size(at, ['Very large', 'Large', 'Middling', 'Small', 'Very small'])} shadow. It covers ${part(share, ['almost nothing', 'a small piece', 'a third', 'half', 'most'])} of the shape.`,
  fills: (share, empty, beyond) =>
    `The shape is ${share}% filled.${empty && empty === beyond ? ` The shadow is out of place ${sidesEn[empty]}.` : `${empty ? ` Some shadow is missing ${sidesEn[empty]}.` : ''}${beyond ? ` The shadow goes past it ${sidesEn[beyond]}.` : ''}`}`,
  found: (shape) => `The shape is filled. It is ${shape}!`,
};
export const texts = spoken({ fr, en });
