/** Every text of the game. A status fits on one line at 360 px: 38 characters at most. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { GadgetId, KartId, Level, PilotId } from './state';
import type { Threat } from './things';

export interface Texts {
  chooser: {
    vehicle: string; driver: string; race: string; summary: string; choose: string; change: string;
    carousel: string; item: string; previous: string; next: string; position(n: number, total: number): string;
    back: string; listen: string; lap: string; loading: string; unavailable: string;
  };
  title: string;
  /** Whom the map comes from: a duty of its licence. */
  credit: string;
  streets: {
    credit: string; data: string; sources: string; timing: string; windows: string;
    directions: Record<string, string>;
    review: Record<'opera' | 'iles' | 'montmartre' | 'invalides', string>; typical: string;
  };
  summary: string;
  learning: string;
  rules: Words[];
  options: { circuit: string; look: string; level: string; laps: string; pilot: string; kart: string; side: string; drive: string; help: string };
  drives: Record<'pouce' | 'boutons' | 'expert', string>;
  /** What each one asks for. */
  ways: Record<'pouce' | 'boutons' | 'expert', string>;
  helps: Record<'oui' | 'non', string>;
  /** Where the help is, and where it is not. */
  where: Record<'oui' | 'non', string>;
  alone: Record<'fou', string>;
  sides: Record<'droite' | 'gauche', string>;
  circuits: Record<'paris' | 'plage' | 'jungle' | 'col' | 'paris-etoile', string>;
  looks: Record<'paris' | 'cartoon' | 'paris1900', string>;
  layouts: Partial<Record<keyof Texts['looks'], string>>;
  levels: Record<Level, string>;
  laps: Record<1 | 3, string>;
  pilots: Record<PilotId, string>;
  /** What the power of each driver does, once its slides have filled it. */
  powers: Record<PilotId, string>;
  /** To who has just been hit, by a gadget or by the power of another driver. */
  struck: Record<'other' | 'bison' | 'moka' | 'remi' | 'croc', string>;
  saved: string;
  splash: string;
  karts: Record<KartId, string>;
  handling: Record<KartId, string>;
  easy: string;
  gauges: readonly string[];
  gadgets: Record<GadgetId, string>;
  gadgetTips: Record<GadgetId, string>;
  warnings: Record<Threat, readonly [string, string]>;
  openUmbrella: string;
  ready: string;
  go: string;
  last: string;
  turn: string;
  state(lap: number, laps: number): string;
  rank(rank: number): string;
  /** What stands beside the large number of the place. */
  ordinal(rank: number): string;
  hints: { start: Words; steer: Words; slide: Words; release: Words; gadget: Words; trick: Words; power: Words; fork: Words };
  tutorial: { steer: Words; slide: Words; release: Words; gadget: Words };
  /** On the podium. */
  record(helped: boolean): string;
  best(time: string, helped: boolean): string;
  slide: string;
  seconds(time: number): string;
  outcome(rank: string, time: string, passed: number): string;
  sprint: {
    mode: string; modes: Record<'classic' | 'sprint', string>; duel: string; hint: string; rematch: string; back: string; pairs: string; unfinished: string;
  };
}

const clock = (time: number, comma: string) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0').replace('.', comma)}`;

export const fr: Texts = {
  chooser: {
    carousel: 'carrousel', item: 'diapositive', previous: 'Précédent', next: 'Suivant', position: (n, total) => `${n} sur ${total}`,
    vehicle: 'Quel kart ?', driver: 'Qui conduit ?', race: 'Quelle course ?', summary: 'Prêt à partir ?',
    choose: 'Choisir', change: 'Changer', back: 'Retour', listen: 'Écouter le nom',
    lap: 'le tour', loading: 'Chargement…', unavailable: 'Course indisponible. Réessaie ou choisis une autre course.',
  },
  sprint: {
    mode: 'Mode', modes: { classic: 'Classique', sprint: 'Paire express' }, duel: 'Paris · 1 tour · contre Bison',
    hint: 'Vise deux rangées. La machine te propulse !', rematch: 'Revanche', back: 'Retour',
    pairs: 'Paires :', unfinished: 'Bison gagne · Tour non terminé',
  },
  title: 'Gomme brûlée',
  credit: 'Source : IGN, BD TOPO®, 15 septembre 2026, Licence Ouverte 2.0. Données modifiées, parcours adapté.',
  streets: {
    review: { opera: 'Opéra', iles: 'Les Îles', montmartre: 'Montmartre', invalides: 'Invalides' },
    directions: { 'Avenue des Champs-Élysées': 'Avenue des Champs-Élysées' },
    typical: 'Fenêtres types, non relevées',
    credit: '© les contributeurs d’OpenStreetMap · ODbL 1.0',
    data: 'L’Étoile · Télécharger les données adaptées',
    sources: 'L’Étoile · Comment les décors sont faits',
    timing: 'Sans record ni fantôme de course',
    windows: 'Fenêtres types sur les façades sans photo',
  },
  summary: 'Pilote ton kart dans Paris, sur la plage, dans la jungle ou au col au couchant. Glisse, lance tes gadgets et esquive les coups des autres.',
  learning: 'On apprend à regarder loin devant, à choisir sa ligne et à sentir le bon moment.',
  rules: [
    'Ton bolide accélère tout seul. Pose le pouce et tire du côté où tu veux aller. Un geste vif et court tourne un peu.',
    ['Dans un virage, tiens Glisse avec l’autre pouce, puis lâche : tu es lancé. D’un seul pouce : tape deux fois et garde-le posé, puis lève-le. Toucher Glisse un instant fait une petite glissade.', 'Au clavier : les flèches tournent, Espace tenu fait glisser. Lâche Espace : tu es lancé.'],
    'Plus la glissade est longue, plus elle lance : les étincelles passent du bleu au vert, puis au rose.',
    ['Les cubes donnent un gadget : touche son bouton, ou pousse vite ton pouce vers le haut sans le lever.', 'Les cubes donnent un gadget : la touche X le lance.'],
    'En l’air, demande une glissade : une figure réussie te relance à l’arrivée.',
    'Les chevrons rouges au sol te lancent, et les écrous augmentent ta vitesse.',
    'À la plage et dans la jungle, le tremplin saute par-dessus l’eau si tu vas vite. À sa gauche, les planches passent toujours.',
    'Chaque glissade remplit le pouvoir de ton pilote. Quand il est prêt, son bouton s’allume.',
    'Un parapluie ouvert arrête un coup, même celui d’un pouvoir. Les autres t’attendent un peu, et la chance aide les derniers.',
    'Sur les circuits avec record, tu peux courir contre le fantôme de ta meilleure course. Les temps avec et sans aide sont séparés.',
    'Au départ, pose le pouce juste avant le feu vert pour partir plus vite. La course fait trois tours, ou un seul.',
  ],
  options: { circuit: 'Circuit', look: 'Décor de Paris', level: 'Vitesse', laps: 'Course', pilot: 'Pilote', kart: 'Bolide', side: 'Boutons', drive: 'Conduite', help: 'Aide' },
  drives: { pouce: 'Pouce', boutons: 'Deux boutons', expert: 'Expert' },
  ways: { pouce: 'Un pouce tourne, l’autre tient Glisse.', boutons: 'Deux boutons sous un pouce, Glisse sous l’autre.', expert: 'Un seul pouce fait tout : tire loin pour glisser, reviens au milieu pour lâcher.' },
  helps: { oui: 'Avec aide', non: 'Sans aide' },
  where: { oui: 'Elle adoucit tes écarts près du bord, à Rapide et à Très rapide. Folle n’a pas d’aide.', non: 'Tu tiens la route tout seul.' },
  alone: { fou: 'Sans aide : tu tiens la route tout seul.' },
  sides: { droite: 'À droite', gauche: 'À gauche' },
  circuits: { paris: 'Paris', plage: 'La plage', jungle: 'La jungle', col: 'Le col au couchant', 'paris-etoile': 'L’Étoile' },
  looks: { paris: 'Aujourd’hui', cartoon: 'Dessin animé', paris1900: '1900' },
  layouts: { paris1900: 'Sens inverse et chrono à part.' },
  levels: { nuit: 'Rapide', normal: 'Très rapide', fou: 'Folle' },
  laps: { 1: 'Un tour', 3: 'Trois tours' },
  pilots: { nox: 'Nox', vesper: 'Vesper', bison: 'Bison', moka: 'Moka', suie: 'Suie', remi: 'Rémi', croc: 'Croc' },
  powers: {
    nox: 'Fantôme : quatre secondes où rien ne te touche.',
    vesper: 'Étincelles : six secondes où tes glissades chargent deux fois plus vite.',
    bison: 'Bélier : cinq secondes à bousculer tous ceux que tu touches.',
    moka: 'Filou : tu prends le gadget de celui qui est devant.',
    suie: 'Envol : tu passes par-dessus tout le monde.',
    remi: 'Grosse basse : tous ceux qui sont près de toi dérapent.',
    croc: 'Morsure : tu bondis et tu ralentis celui qui est devant.',
  },
  struck: { other: 'Touché !', bison: 'Bousculé !', moka: 'Gadget volé !', remi: 'Ça dérape !', croc: 'Mordu !' },
  saved: 'Paré !',
  splash: 'Plouf !',
  karts: { lame: 'Essorage', frelon: 'Bras-en-l’Air', bulldog: 'Haltère', comete: 'Flambée' },
  handling: {
    frelon: 'Il part vite et serre les virages.',
    bulldog: 'Il garde mieux sa vitesse sur le bas-côté et bouge peu quand on le cogne.',
    lame: 'Tes glissades chargent le turbo plus vite.',
    comete: 'Il file le plus vite en ligne droite et prend les virages large.',
  },
  easy: 'Facile',
  gauges: ['Vitesse de pointe', 'Accélération', 'Virage serré', 'Poids', 'Charge du turbo'],
  gadgets: { pneu: 'Pneu', matelas: 'Matelas', mousse: 'Mousse', parapluie: 'Parapluie', gant: 'Gant', canette: 'Canette', piano: 'Piano' },
  gadgetTips: { pneu: 'Roule devant toi', matelas: 'Rebond derrière toi', mousse: 'Mousse derrière toi', parapluie: 'Arrête un coup', gant: 'Frappe juste devant', canette: 'Te donne un élan', piano: 'Fonce à travers le peloton' },
  warnings: {
    pneu: ['Attention au pneu !', 'Change de ligne.'],
    matelas: ['Attention au matelas !', 'Contourne-le.'],
    mousse: ['Attention à la mousse !', 'Passe sur le côté.'],
    danger: ['Obstacle roulant !', 'Passe sur le côté.'],
    gant: ['Gant derrière toi !', 'Change de ligne.'],
    piano: ['Attention au piano !', 'Reste à distance.'],
    bison: ['Bison charge !', 'Reste à distance.'],
    moka: ['Moka veut ton gadget !', 'Utilise ton gadget.'],
    remi: ['Rémi prépare ses basses !', 'Éloigne-toi de Rémi.'],
    croc: ['Croc se rapproche !', 'Prends de l’avance.'],
  },
  openUmbrella: 'Ouvre ton parapluie !',
  ready: 'Prépare-toi…',
  go: 'Fonce !',
  last: 'Dernier tour !',
  turn: 'Demi-tour !',
  state: (lap, laps) => `Tour ${lap} sur ${laps}`,
  rank: (rank) => (rank === 1 ? '1er' : `${rank}e`),
  ordinal: (rank) => (rank === 1 ? 'er' : 'e'),
  hints: {
    start: ['Pose le pouce juste avant le feu vert.', 'Appuie sur une flèche juste avant le feu vert.'],
    steer: ['Tire du côté où tu veux aller.', 'Les flèches gauche et droite tournent.'],
    slide: ['Dans un virage, tiens le bouton Glisse.', 'Dans un virage, tiens Espace : ça glisse.'],
    release: ['Lâche Glisse : tu es lancé !', 'Lâche Espace : tu es lancé !'],
    gadget: ['Touche le gadget, ou pousse ton pouce vers le haut.', 'La touche X lance le gadget.'],
    trick: ['En l’air, touche Glisse : une figure !', 'En l’air, appuie sur Espace : une figure !'],
    fork: 'À gauche, les planches. À droite, le saut : fonce !',
    power: ['Pouvoir prêt : touche-le, ou pousse ton pouce vers le haut.', 'Ton pouvoir est prêt : touche X.'],
  },
  tutorial: {
    steer: ['Pose le pouce et tire à gauche ou à droite.', 'Tourne avec les flèches gauche et droite.'],
    slide: ['Dans un virage, tiens le bouton Glisse.', 'Dans un virage, tiens Espace avec une flèche : ça glisse.'],
    release: ['Tiens Glisse, puis lâche : tu es lancé !', 'Glisse, puis lâche Espace : tu es lancé !'],
    gadget: ['Tu as un gadget : touche son bouton.', 'Tu as un gadget : lance-le avec la touche X.'],
  },
  record: (helped) => `Record ${helped ? 'avec' : 'sans'} aide !`,
  best: (time, helped) => `Record ${helped ? 'avec' : 'sans'} aide : ${time}`,
  slide: 'Glisse',
  seconds: (time) => clock(time, ','),
  outcome: (rank, time, passed) => `Tu finis ${rank} en ${time}.${passed > 1 ? ` ${passed} dépassements.` : ''}`,
};

export const en: Texts = {
  chooser: {
    carousel: 'carousel', item: 'slide', previous: 'Previous', next: 'Next', position: (n, total) => `${n} of ${total}`,
    vehicle: 'Which kart?', driver: 'Who’s driving?', race: 'Which race?', summary: 'Ready to race?',
    choose: 'Choose', change: 'Change', back: 'Back', listen: 'Hear the name',
    lap: 'per lap', loading: 'Loading…', unavailable: 'Race unavailable. Try again or choose another race.',
  },
  sprint: {
    mode: 'Mode', modes: { classic: 'Classic', sprint: 'Spin Sprint' }, duel: 'Paris · 1 lap · vs Bison',
    hint: 'Hit two rows for a burst!', rematch: 'Rematch', back: 'Back',
    pairs: 'Pairs:', unfinished: 'Bison wins · Lap unfinished',
  },
  title: 'Burnt Rubber',
  credit: 'Source: IGN, BD TOPO®, 15 September 2026, Open Licence 2.0. Data changed, route adapted.',
  streets: {
    review: { opera: 'Opera', iles: 'The Islands', montmartre: 'Montmartre', invalides: 'Invalides' },
    directions: { 'Avenue des Champs-Élysées': 'Champs-Elysees' },
    typical: 'Typical windows, not surveyed',
    credit: '© OpenStreetMap contributors · ODbL 1.0',
    data: 'Etoile · Download the adapted map data',
    sources: 'Etoile · How the scenery was made',
    timing: 'No saved time or race ghost',
    windows: 'Typical windows on buildings without photos',
  },
  summary: 'Race through Paris, along the beach, into the jungle or over the mountain pass at sunset. Drift, use gadgets and dodge your rivals’ tricks.',
  learning: 'You learn to look far ahead, to choose your line and to feel the right moment.',
  rules: [
    'Your racer speeds up by itself. Put your thumb down and pull to the side you want to go. A quick short swipe turns a little.',
    ['In a bend, hold Slide with the other thumb, then let go: off you go. With one thumb: tap twice and keep it down, then lift it. A short touch on Slide gives a small slide.', 'On a keyboard: the arrows steer, hold Space to slide. Let go of Space: off you go.'],
    'The longer the slide, the stronger the boost: the sparks turn from blue to green, then to pink.',
    ['The cubes hold a gadget: touch its button, or push your thumb up quickly without lifting it.', 'The cubes hold a gadget: the X key uses it.'],
    'In the air, ask for a slide: a good trick gives you a boost when you land.',
    'The red chevrons on the ground give a boost, and the nuts raise your speed.',
    'At the beach and in the jungle, the ramp jumps over the water if you are fast. On its left, the planks always get you across.',
    'Each slide fills the power of your driver. When it is ready, its button lights up.',
    'An open umbrella stops one blow, even from a power. The others wait for you a little, and luck helps the last ones.',
    'On tracks with records, race the ghost of your best run. Times with and without help are kept separately.',
    'At the start, put your thumb down just before the green light to leave faster. A race has three laps, or one.',
  ],
  options: { circuit: 'Track', look: 'Paris scenery', level: 'Speed', laps: 'Race', pilot: 'Driver', kart: 'Racer', side: 'Buttons', drive: 'Driving', help: 'Help' },
  drives: { pouce: 'Thumb', boutons: 'Two buttons', expert: 'Expert' },
  ways: { pouce: 'One thumb steers, the other one holds Slide.', boutons: 'Two buttons under one thumb, Slide under the other.', expert: 'One thumb does it all: pull far to slide, come back to the middle to let go.' },
  helps: { oui: 'With help', non: 'No help' },
  where: { oui: 'It softens your swerves near the edge, on Fast and Very fast. Crazy has no help.', non: 'You steer on your own.' },
  alone: { fou: 'No help here: you hold the road by yourself.' },
  sides: { droite: 'On the right', gauche: 'On the left' },
  circuits: { paris: 'Paris', plage: 'The beach', jungle: 'The jungle', col: 'The pass at sunset', 'paris-etoile': 'Etoile · Paris' },
  looks: { paris: 'Today', cartoon: 'Cartoon', paris1900: '1900' },
  layouts: { paris1900: 'Reverse route with its own times.' },
  levels: { nuit: 'Fast', normal: 'Very fast', fou: 'Crazy' },
  laps: { 1: 'One lap', 3: 'Three laps' },
  pilots: { nox: 'Nox', vesper: 'Vesper', bison: 'Bison', moka: 'Moka', suie: 'Suie', remi: 'Remy', croc: 'Croc' },
  powers: {
    nox: 'Ghost: four seconds when nothing can touch you.',
    vesper: 'Sparks: six seconds when your slides charge twice as fast.',
    bison: 'Ram: five seconds to knock away everyone you touch.',
    moka: 'Rascal: you take the gadget of the one ahead.',
    suie: 'Flight: you go over everybody.',
    remi: 'Big bass: everyone near you skids.',
    croc: 'Bite: you leap, and you slow down the one ahead.',
  },
  struck: { other: 'Hit!', bison: 'Knocked away!', moka: 'Gadget stolen!', remi: 'You skid!', croc: 'Bitten!' },
  saved: 'Blocked!',
  splash: 'Splash!',
  karts: { lame: 'Spin Cycle', frelon: 'Hands Up', bulldog: 'Deadlift', comete: 'Cookout' },
  handling: {
    frelon: 'It pulls away quickly and takes tight turns.',
    bulldog: 'It keeps more speed on the verge and barely moves when bumped.',
    lame: 'Your slides charge the boost faster.',
    comete: 'It’s fastest on the straight and takes wide turns.',
  },
  easy: 'Easy',
  gauges: ['Top speed', 'Acceleration', 'Tight turning', 'Weight', 'Boost charge'],
  gadgets: { pneu: 'Tyre', matelas: 'Mattress', mousse: 'Foam', parapluie: 'Umbrella', gant: 'Glove', canette: 'Can', piano: 'Piano' },
  gadgetTips: { pneu: 'Rolls out ahead', matelas: 'Drops a springy trap behind', mousse: 'Leaves slippery foam behind', parapluie: 'Blocks one hit', gant: 'Punches just ahead', canette: 'Gives you a boost', piano: 'Charge through the pack' },
  warnings: {
    pneu: ['Watch for the tyre!', 'Change lanes.'],
    matelas: ['Watch for the mattress!', 'Steer around it.'],
    mousse: ['Watch for the foam!', 'Go around it.'],
    danger: ['Rolling obstacle!', 'Go around it.'],
    gant: ['Glove behind you!', 'Change lanes.'],
    piano: ['Watch for the piano!', 'Keep your distance.'],
    bison: ['Bison is charging!', 'Keep your distance.'],
    moka: ['Moka wants your gadget!', 'Use your gadget.'],
    remi: ['Remy is about to play bass!', 'Move away from Remy.'],
    croc: ['Croc is closing in!', 'Pull away.'],
  },
  openUmbrella: 'Open your umbrella!',
  ready: 'Get ready…',
  go: 'Go!',
  last: 'Last lap!',
  turn: 'Turn around!',
  state: (lap, laps) => `Lap ${lap} of ${laps}`,
  rank: (rank) => `${rank}${['st', 'nd', 'rd'][rank - 1] ?? 'th'}`,
  ordinal: (rank) => ['st', 'nd', 'rd'][rank - 1] ?? 'th',
  hints: {
    start: ['Put your thumb down just before the green light.', 'Press an arrow just before the green light.'],
    steer: ['Pull to the side you want to go.', 'The left and right arrows steer.'],
    slide: ['In a bend, hold the Slide button.', 'In a bend, hold Space: you slide.'],
    release: ['Let go of Slide: off you go!', 'Let go of Space: off you go!'],
    gadget: ['Touch the gadget, or push your thumb up.', 'The X key uses the gadget.'],
    trick: ['In the air, touch Slide: a trick!', 'In the air, press Space: a trick!'],
    fork: 'On the left, the planks. On the right, the jump: go fast!',
    power: ['Power ready: touch it, or push your thumb up.', 'Your power is ready: press X.'],
  },
  tutorial: {
    steer: ['Put your thumb down and pull left or right.', 'Steer with the left and right arrows.'],
    slide: ['In a bend, hold the Slide button.', 'In a bend, hold Space with an arrow: you slide.'],
    release: ['Hold Slide, then let go: off you go!', 'Slide, then let go of Space: off you go!'],
    gadget: ['You have a gadget: touch its button.', 'You have a gadget: use it with the X key.'],
  },
  record: (helped) => `Record with${helped ? '' : 'out'} help!`,
  best: (time, helped) => `Best with${helped ? '' : 'out'} help: ${time}`,
  slide: 'Slide',
  seconds: (time) => clock(time, '.'),
  outcome: (rank, time, passed) => `You finish ${rank} in ${time}.${passed > 1 ? ` ${passed} overtakes.` : ''}`,
};

export const texts = spoken({ fr, en });
