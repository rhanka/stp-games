/** The closed list from which every nickname is made: an animal, then what it is like. Two numbers travel, never a text. A word is never moved or removed: only added at the end. */
import { spoken } from '../core/i18n';

const fr = {
  animals: ['Renard', 'Panda', 'Lapin', 'Dauphin', 'Hibou', 'Tigre', 'Koala', 'Castor', 'Lion', 'Pingouin', 'Chat', 'Loup', 'Ours', 'Écureuil', 'Canard', 'Cheval', 'Mouton', 'Zèbre', 'Chameau', 'Lézard', 'Papillon', 'Corbeau', 'Phoque', 'Raton'],
  traits: ['bleu', 'vert', 'rouge', 'doré', 'violet', 'orange', 'rapide', 'calme', 'curieux', 'joyeux', 'malin', 'rieur', 'géant', 'rêveur', 'brave', 'lunaire', 'solaire', 'agile', 'discret', 'pressé'],
  join: (animal: string, trait: string) => `${animal} ${trait}`,
};
const en: typeof fr = {
  animals: ['Fox', 'Panda', 'Rabbit', 'Dolphin', 'Owl', 'Tiger', 'Koala', 'Beaver', 'Lion', 'Penguin', 'Cat', 'Wolf', 'Bear', 'Squirrel', 'Duck', 'Horse', 'Sheep', 'Zebra', 'Camel', 'Lizard', 'Butterfly', 'Raven', 'Seal', 'Raccoon'],
  traits: ['Blue', 'Green', 'Red', 'Golden', 'Purple', 'Orange', 'Fast', 'Calm', 'Curious', 'Happy', 'Clever', 'Laughing', 'Giant', 'Dreamy', 'Brave', 'Lunar', 'Solar', 'Agile', 'Discreet', 'Hurried'],
  join: (animal, trait) => `${trait} ${animal}`,
};

/** The place of the animal, then of the trait. */
export type Nickname = readonly [number, number];

export const words = spoken({ fr, en });
export const WORDS = { fr, en };

/** The nickname in the language of this device. Null for anything but two numbers of the list. */
export function nicknameFrom(value: unknown): string | null {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isInteger)) return null;
  const [animal, trait] = [words.animals[value[0]], words.traits[value[1]]];
  return typeof animal === 'string' && typeof trait === 'string' ? words.join(animal, trait) : null;
}
