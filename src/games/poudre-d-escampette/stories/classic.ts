/** What only the three parts say: it comes with them, not with the game. */
import { language } from '../../../core/i18n';
import type { RunId } from '../runs';
const many = (count: number, one: string, more: string) => `${count} ${count > 1 ? more : one}`;

export const fr = {
  runs: {
    moufles: ['Les Moufles', 'De grands virages pour commencer.'], bosquets: ['Les Bosquets', 'Entre les sapins.'],
    toboggan: ['Le Toboggan', 'Des bosses, et encore des bosses.'], saute: ['Saute-Route', 'Un tremplin passe par-dessus la route.'],
    chamois: ['Les Chamois', 'Ils traversent sans regarder.'], flambeaux: ['Les Flambeaux', 'La nuit, à la lueur des torches.'],
    patinoire: ['La Patinoire', 'De la glace : tourne tôt, et doucement.'], pont: ['Le Pont du Gel', 'Étroit, avec du vide des deux côtés.'],
    tunnel: ['Le Tunnel', 'Sous la glace, entre les cristaux.'], mur: ['Le Mur', 'Très raide, avec des bosses serrées.'],
    tempete: ['La Tempête', 'Le vent pousse : penche-toi contre lui.'], grande: ['La Grande Escampette', 'Toute la montagne d’un coup.'],
  } satisfies Record<RunId, readonly [string, string]> as Record<RunId, readonly [string, string]>,
  seconds: (value: number) => `${value.toFixed(1).replace('.', ',')} s`,
  metres: (value: number) => `${value} m`,
  doors: (count: number, need: number) => `Portes ${count}/${need}`,
  goal: (time: string) => `Vise ${time}`,
  best: (time: string, wanted: string) => `Ton record : ${time}. Vise ${wanted}`,
  arrived: (time: string, stars: number) => `Arrivée en ${time}, ${many(stars, 'étoile', 'étoiles')} sur 3.`,
  opened: (name: string) => `Une piste s’ouvre : ${name} !`,
  slower: (time: string) => `Descends en moins de ${time} pour une étoile de plus.`,
  fewer: (count: number) => `Passe ${many(count, 'porte', 'portes')} pour une étoile de plus.`,
  record: 'C’est ton record !',
  perfect: 'Bravo, c’est du grand ski !',
  day: {
    name: 'La piste du jour', note: 'La même pour tous, jusqu’à minuit.', once: 'Ton premier essai compte !',
    tried: (time: string) => `Ton essai du jour : ${time}`, row: (count: number) => `${many(count, 'jour', 'jours')} de suite. À toi !`, late: (count: number) => `Portes ratées : +${count} s`,
    first: (time: string, row: number) => `${time} : c’est ton temps du jour${row > 1 ? `, ${row} jours de suite` : ''}. Une autre piste t’attend demain.`,
    again: (time: string, first: string) => `${time} pour t’entraîner. Ton essai du jour reste ${first}.`,
  },
  free: {
    name: 'La glisse libre', note: 'Va le plus loin possible : la boule te suit !', best: (far: number) => `Ton record : ${far} m`,
    goals: {
      far: (count: number) => `Va jusqu’à ${count} m`, snowmen: (count: number) => `Fais voler ${count} bonshommes de neige`, tricks: (count: number) => `Réussis ${count} figures`,
      air: (count: number) => `Reste ${count} s en l’air`, points: (count: number) => `Marque ${count} points de figures`, turns: (count: number) => `Fais ${count} tours ou saltos`,
    },
    left: {
      far: (now: number, count: number) => `But : ${now}/${count} m`, snowmen: (now: number, count: number) => `Bonshommes : ${now}/${count}`, tricks: (now: number, count: number) => `Figures : ${now}/${count}`,
      air: (now: number, count: number) => `En l’air : ${now}/${count} s`, points: (now: number, count: number) => `Points : ${now}/${count}`, turns: (now: number, count: number) => `Tours : ${now}/${count}`,
    },
    done: (goal: string) => `Réussi : ${goal} !`,
    caught: (far: string) => `La boule t’attrape après ${far}.`, reached: (count: number) => `Tu gagnes ${many(count, 'étoile', 'étoiles')}.`, record: 'C’est ton record !',
    next: 'Tes buts t’attendent pour la prochaine fois.',
  },
};
export type ModeTexts = typeof fr;
export const en: ModeTexts = {
  runs: {
    moufles: ['Mittens', 'Wide bends to begin with.'], bosquets: ['The Thickets', 'In and out of the pines.'],
    toboggan: ['The Slide', 'Bumps, and more bumps.'], saute: ['Hop the Road', 'A ramp takes you over the road.'],
    chamois: ['The Chamois', 'They cross without looking.'], flambeaux: ['Torchlight', 'At night, by the light of the torches.'],
    patinoire: ['The Ice Rink', 'Ice: turn early, and gently.'], pont: ['Frost Bridge', 'Narrow, with a drop on both sides.'],
    tunnel: ['The Tunnel', 'Under the ice, among the crystals.'], mur: ['The Wall', 'Very steep, with close bumps.'],
    tempete: ['The Storm', 'The wind pushes: lean against it.'], grande: ['The Great Getaway', 'The whole mountain at once.'],
  },
  seconds: (value) => `${value.toFixed(1)} s`,
  metres: (value) => `${value} m`,
  doors: (count, need) => `Gates ${count}/${need}`,
  goal: (time) => `Aim for ${time}`,
  best: (time, wanted) => `Your best: ${time}. Aim for ${wanted}`,
  arrived: (time, stars) => `Down in ${time}, ${many(stars, 'star', 'stars')} out of 3.`,
  opened: (name) => `A new run opens: ${name}!`,
  slower: (time) => `Get down in less than ${time} for one more star.`,
  fewer: (count) => `Pass ${many(count, 'gate', 'gates')} for one more star.`,
  record: 'That is your best time!',
  perfect: 'Well done, what a run!',
  day: {
    name: 'Slope of the day', note: 'The same for all, until midnight.', once: 'Your first try counts!',
    tried: (time) => `Your try today: ${time}`, row: (count) => `${many(count, 'day', 'days')} in a row. Your turn!`, late: (count) => `Missed gates: +${count} s`,
    first: (time, row) => `${time}: that is your time today${row > 1 ? `, ${row} days in a row` : ''}. Another slope waits for you tomorrow.`,
    again: (time, first) => `${time} for practice. Your try today stays ${first}.`,
  },
  free: {
    name: 'Free ride', note: 'Go as far as you can: the ball is after you!', best: (far) => `Your best: ${far} m`,
    goals: {
      far: (count) => `Reach ${count} m`, snowmen: (count) => `Burst ${count} snowmen`, tricks: (count) => `Land ${count} tricks`,
      air: (count) => `Spend ${count} s in the air`, points: (count) => `Score ${count} trick points`, turns: (count) => `Do ${count} spins or somersaults`,
    },
    left: {
      far: (now, count) => `Goal: ${now}/${count} m`, snowmen: (now, count) => `Snowmen: ${now}/${count}`, tricks: (now, count) => `Tricks: ${now}/${count}`,
      air: (now, count) => `In the air: ${now}/${count} s`, points: (now, count) => `Points: ${now}/${count}`, turns: (now, count) => `Turns: ${now}/${count}`,
    },
    done: (goal) => `Done: ${goal}!`,
    caught: (far) => `The ball catches you after ${far}.`, reached: (count) => `You win ${many(count, 'star', 'stars')}.`, record: 'That is your furthest ride!',
    next: 'Your goals will wait for the next ride.',
  },
};
export const texts = { fr, en }[language];
