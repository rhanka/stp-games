export type LevelKey = 'facile' | 'moyen' | 'difficile';

export interface WordEntry {
  readonly text: string;
  /** Other family indices (0..3) in this same board that this word plausibly fits. */
  readonly also?: readonly number[];
}

export interface FamilyEntry {
  readonly title: string;
  /** Tier 0 (easiest) to 3 (subtlest), paired with engraved corner crest. */
  readonly tier: 0 | 1 | 2 | 3;
  readonly words: readonly [WordEntry, WordEntry, WordEntry, WordEntry];
}

export interface BoardEntry {
  readonly id: string;
  readonly level: LevelKey;
  readonly families: readonly [FamilyEntry, FamilyEntry, FamilyEntry, FamilyEntry];
}

const w = (text: string, also?: readonly number[]): WordEntry => (also ? { text, also } : { text });

/**
 * 30 independently authored French boards (10 facile, 10 moyen, 10 difficile).
 * Every word is <= 9 chars, properly accented, ordinary everyday language, and
 * every board has a unique exact-cover partition over its declared candidate graph.
 */
export const BOARDS_FR: readonly BoardEntry[] = [
  // --- FACILE (10) ---
  {
    id: 'fr-f-1', level: 'facile',
    families: [
      { title: 'Arbres de la forêt', tier: 0, words: [w('Chêne'), w('Hêtre'), w('Bouleau'), w('Érable')] },
      { title: 'Instruments à vent', tier: 1, words: [w('Flûte'), w('Hautbois'), w('Cor'), w('Basson')] },
      { title: 'Outils du menuisier', tier: 2, words: [w('Rabot'), w('Scie'), w('Marteau'), w('Ciseau')] },
      { title: 'Légumes racines', tier: 3, words: [w('Carotte'), w('Navet'), w('Radis'), w('Panais')] },
    ],
  },
  {
    id: 'fr-f-2', level: 'facile',
    families: [
      { title: 'Fleurs du jardin', tier: 0, words: [w('Tulipe'), w('Jonquille'), w('Pivoine'), w('Lilas')] },
      { title: 'Sports de raquette', tier: 1, words: [w('Tennis'), w('Squash'), w('Padel'), w('Badminton')] },
      { title: 'Ustensiles de cuisine', tier: 2, words: [w('Louche'), w('Fouet'), w('Râpe'), w('Passoire')] },
      { title: 'Pierres précieuses', tier: 3, words: [w('Rubis'), w('Émeraude'), w('Saphir'), w('Diamant')] },
    ],
  },
  {
    id: 'fr-f-3', level: 'facile',
    families: [
      { title: 'Oiseaux des bois', tier: 0, words: [w('Merle'), w('Mésange'), w('Pic'), w('Geai')] },
      { title: 'Pâtes alimentaires', tier: 1, words: [w('Penne'), w('Fusilli'), w('Ravioli'), w('Macaroni')] },
      { title: 'Métiers du bâtiment', tier: 2, words: [w('Maçon'), w('Couvreur'), w('Plombier'), w('Peintre')] },
      { title: 'Danses de salon', tier: 3, words: [w('Valse'), w('Polka'), w('Mazurka'), w('Tango')] },
    ],
  },
  {
    id: 'fr-f-4', level: 'facile',
    families: [
      { title: 'Fromages de région', tier: 0, words: [w('Comté'), w('Brie'), w('Morbier'), w('Cantal')] },
      { title: 'Poissons de rivière', tier: 1, words: [w('Truite'), w('Brochet'), w('Carpe'), w('Perche')] },
      { title: 'Nuances de bleu', tier: 2, words: [w('Azur'), w('Marine'), w('Cobalt'), w('Indigo')] },
      { title: 'Pièces de la maison', tier: 3, words: [w('Cuisine'), w('Salon'), w('Grenier'), w('Cellier')] },
    ],
  },
  {
    id: 'fr-f-5', level: 'facile',
    families: [
      { title: 'Fruits à noyau', tier: 0, words: [w('Pêche'), w('Cerise'), w('Prune'), w('Abricot')] },
      { title: 'Percussions', tier: 1, words: [w('Tambour'), w('Cymbale'), w('Triangle'), w('Timbale')] },
      { title: 'Vents connus', tier: 2, words: [w('Mistral'), w('Sirocco'), w('Alizé'), w('Bise')] },
      { title: 'Parties d’un livre', tier: 3, words: [w('Préface'), w('Chapitre'), w('Index'), w('Reliure')] },
    ],
  },
  {
    id: 'fr-f-6', level: 'facile',
    families: [
      { title: 'Herbes aromatiques', tier: 0, words: [w('Thym'), w('Basilic'), w('Persil'), w('Romarin')] },
      { title: 'Bateaux à voile', tier: 1, words: [w('Goélette'), w('Caravelle'), w('Dériveur'), w('Brick')] },
      { title: 'Sports nautiques', tier: 2, words: [w('Aviron'), w('Surf'), w('Plongée'), w('Kayak')] },
      { title: 'Fils et textiles', tier: 3, words: [w('Lin'), w('Laine'), w('Coton'), w('Soie')] },
    ],
  },
  {
    id: 'fr-f-7', level: 'facile',
    families: [
      { title: 'Mammifères marins', tier: 0, words: [w('Dauphin'), w('Phoque'), w('Morse'), w('Baleine')] },
      { title: 'Outils de jardin', tier: 1, words: [w('Bêche'), w('Râteau'), w('Arrosoir'), w('Sécateur')] },
      { title: 'Épices du placard', tier: 2, words: [w('Cumin'), w('Curcuma'), w('Paprika'), w('Cannelle')] },
      { title: 'Sièges de la maison', tier: 3, words: [w('Chaise'), w('Fauteuil'), w('Tabouret'), w('Canapé')] },
    ],
  },
  {
    id: 'fr-f-8', level: 'facile',
    families: [
      { title: 'Insectes du pré', tier: 0, words: [w('Abeille'), w('Fourmi'), w('Cigale'), w('Bourdon')] },
      { title: 'Figures de géométrie', tier: 1, words: [w('Carré'), w('Losange'), w('Cercle'), w('Hexagone')] },
      { title: 'Pains du boulanger', tier: 2, words: [w('Baguette'), w('Ficelle'), w('Brioche'), w('Boule')] },
      { title: 'Vêtements d’hiver', tier: 3, words: [w('Écharpe'), w('Bonnet'), w('Manteau'), w('Moufle')] },
    ],
  },
  {
    id: 'fr-f-9', level: 'facile',
    families: [
      { title: 'Reliefs de montagne', tier: 0, words: [w('Sommet'), w('Vallée'), w('Col'), w('Crête')] },
      { title: 'Instruments à cordes', tier: 1, words: [w('Violon'), w('Harpe'), w('Alto'), w('Guitare')] },
      { title: 'Sports d’équipe', tier: 2, words: [w('Hockey'), w('Handball'), w('Rugby'), w('Basket')] },
      { title: 'Vaisselle de table', tier: 3, words: [w('Assiette'), w('Bol'), w('Tasse'), w('Soucoupe')] },
    ],
  },
  {
    id: 'fr-f-10', level: 'facile',
    families: [
      { title: 'Céréales cultivées', tier: 0, words: [w('Blé'), w('Avoine'), w('Seigle'), w('Orge')] },
      { title: 'Signes de ponctuation', tier: 1, words: [w('Virgule'), w('Point'), w('Tiret'), w('Crochet')] },
      { title: 'Outils de dessin', tier: 2, words: [w('Crayon'), w('Compas'), w('Équerre'), w('Fusain')] },
      { title: 'Moments du jour', tier: 3, words: [w('Aube'), w('Midi'), w('Soir'), w('Minuit')] },
    ],
  },

  // --- MOYEN (10, polysemy bridges) ---
  {
    id: 'fr-m-1', level: 'moyen',
    families: [
      // Trap: « Touche » (violin fingerboard) evokes « Actions sur un écran », but belongs to violin parts.
      { title: 'Pièces d’un violon', tier: 0, words: [w('Âme'), w('Chevalet'), w('Touche', [1]), w('Éclisse')] },
      { title: 'Gestes sur un écran', tier: 1, words: [w('Glisser'), w('Pincer'), w('Balayer'), w('Tapoter')] },
      { title: 'Éléments d’un port', tier: 2, words: [w('Quai'), w('Jetée'), w('Bouée'), w('Phare')] },
      { title: 'Nuages du ciel', tier: 3, words: [w('Cumulus'), w('Stratus'), w('Cirrus'), w('Nimbus')] },
    ],
  },
  {
    id: 'fr-m-2', level: 'moyen',
    families: [
      // Trap: « Clé » (music clef) evokes a wrench in « Outils du bricoleur ».
      { title: 'Termes de musique', tier: 0, words: [w('Clé', [1]), w('Dièse'), w('Accord'), w('Mesure')] },
      { title: 'Outils du bricoleur', tier: 1, words: [w('Mètre'), w('Niveau'), w('Clou'), w('Pince')] },
      { title: 'Fruits secs', tier: 2, words: [w('Noix'), w('Amande'), w('Noisette'), w('Pistache')] },
      { title: 'Temps de conjugaison', tier: 3, words: [w('Présent'), w('Futur'), w('Imparfait'), w('Passé')] },
    ],
  },
  {
    id: 'fr-m-3', level: 'moyen',
    families: [
      // Trap: « Racine » evokes square root in « Termes de calcul ».
      { title: 'Parts d’un arbre', tier: 0, words: [w('Tronc'), w('Racine', [1]), w('Branche'), w('Écorce')] },
      { title: 'Termes de calcul', tier: 1, words: [w('Angle'), w('Somme'), w('Droite'), w('Facteur')] },
      { title: 'Tissus délicats', tier: 2, words: [w('Velours'), w('Satin'), w('Taffetas'), w('Organza')] },
      { title: 'Métiers des lettres', tier: 3, words: [w('Poète'), w('Auteur'), w('Conteur'), w('Essayiste')] },
    ],
  },
  {
    id: 'fr-m-4', level: 'moyen',
    families: [
      // Trap: « Cheval » (vaulting horse) evokes farm animals, yet completes the 4 gym apparatuses.
      { title: 'Agrès de gymnastique', tier: 0, words: [w('Poutre'), w('Cheval', [1]), w('Anneaux'), w('Barres')] },
      { title: 'Animaux de la ferme', tier: 1, words: [w('Vache'), w('Mouton'), w('Poule'), w('Chèvre')] },
      { title: 'Desserts au four', tier: 2, words: [w('Clafoutis'), w('Tarte'), w('Flan'), w('Crumble')] },
      { title: 'Roches et pierres', tier: 3, words: [w('Granit'), w('Ardoise'), w('Calcaire'), w('Basalte')] },
    ],
  },
  {
    id: 'fr-m-5', level: 'moyen',
    families: [
      // Trap: « Ail » (clove/tooth of garlic) evokes cooking ingredients, yet belongs with toothed items.
      { title: 'Ont une ou des dents', tier: 0, words: [w('Peigne'), w('Scie'), w('Fourche'), w('Ail', [1])] },
      { title: 'Base d’un sauté', tier: 1, words: [w('Oignon'), w('Échalote'), w('Persil'), w('Poivre')] },
      { title: 'Mesures anciennes', tier: 2, words: [w('Pouce'), w('Pied'), w('Toise'), w('Lieue')] },
      { title: 'Couleurs de cheveux', tier: 3, words: [w('Blond'), w('Châtain'), w('Roux'), w('Brun')] },
    ],
  },
  {
    id: 'fr-m-6', level: 'moyen',
    families: [
      // Trap: « Chou » evokes vegetables in « Plantes du potager », yet has leaves (« feuille »).
      { title: 'Portent une feuille', tier: 0, words: [w('Cahier'), w('Arbre'), w('Métal'), w('Chou', [1])] },
      { title: 'Plantes du potager', tier: 1, words: [w('Carotte'), w('Poireau'), w('Navet'), w('Laitue')] },
      { title: 'Outils de mesure', tier: 2, words: [w('Balance'), w('Horloge'), w('Sextant'), w('Boussole')] },
      { title: 'Mots du théâtre', tier: 3, words: [w('Rideau'), w('Scène'), w('Acte'), w('Coulisse')] },
    ],
  },
  {
    id: 'fr-m-7', level: 'moyen',
    families: [
      // Trap: « Cadre » (bike frame) looks like a picture frame for the museum family.
      { title: 'Pièces d’un vélo', tier: 0, words: [w('Chaîne'), w('Pédale'), w('Selle'), w('Cadre', [1])] },
      { title: 'Vus dans un musée', tier: 1, words: [w('Tableau'), w('Statue'), w('Socle'), w('Vitrine')] },
      { title: 'Oiseaux marins', tier: 2, words: [w('Mouette'), w('Macareux'), w('Fou'), w('Goéland')] },
      { title: 'Styles musicaux', tier: 3, words: [w('Jazz'), w('Soul'), w('Salsa'), w('Blues')] },
    ],
  },
  {
    id: 'fr-m-8', level: 'moyen',
    families: [
      // Trap: « Pont » (ship deck) evokes road bridges, yet completes the 4 ship parts.
      { title: 'Parties d’un navire', tier: 0, words: [w('Quille'), w('Coque'), w('Mât'), w('Pont', [1])] },
      { title: 'Ouvrages de voirie', tier: 1, words: [w('Chaussée'), w('Trottoir'), w('Tunnel'), w('Viaduc')] },
      { title: 'Signes du solfège', tier: 2, words: [w('Bémol'), w('Octave'), w('Silence'), w('Tempo')] },
      { title: 'Champignons des bois', tier: 3, words: [w('Cèpe'), w('Morille'), w('Girolle'), w('Truffe')] },
    ],
  },
  {
    id: 'fr-m-9', level: 'moyen',
    families: [
      // Trap: « Aiguille » (clock hand) evokes sewing tools, yet belongs to watch parts.
      { title: 'Pièces d’une montre', tier: 0, words: [w('Aiguille', [1]), w('Couronne'), w('Ressort'), w('Cadran')] },
      { title: 'Outils de couture', tier: 1, words: [w('Dé'), w('Bobine'), w('Ciseaux'), w('Épingle')] },
      { title: 'Coquillages marins', tier: 2, words: [w('Moule'), w('Huître'), w('Palourde'), w('Coque')] },
      { title: 'Mots d’astronomie', tier: 3, words: [w('Comète'), w('Orbite'), w('Éclipse'), w('Planète')] },
    ],
  },
  {
    id: 'fr-m-10', level: 'moyen',
    families: [
      // Trap: « Colonne » (text column) evokes architectural pillars, yet completes page elements.
      { title: 'Parts d’une page', tier: 0, words: [w('Marge'), w('Ligne'), w('Colonne', [1]), w('Titre')] },
      { title: 'Éléments de façade', tier: 1, words: [w('Pilier'), w('Arche'), w('Voûte'), w('Fronton')] },
      { title: 'Animaux nocturnes', tier: 2, words: [w('Hibou'), w('Blaireau'), w('Loir'), w('Hérisson')] },
      { title: 'Saveurs de base', tier: 3, words: [w('Sucré'), w('Salé'), w('Acide'), w('Amer')] },
    ],
  },

  // --- DIFFICILE (10, every board documents its trap word(s) and why they belong elsewhere) ---
  {
    id: 'fr-d-1', level: 'difficile',
    families: [
      // Traps: « Main » fits « Parties du corps » and « Chapeau » fits « Couvre-chefs »,
      // yet both are required to complete « Après "coup de" » because neither target family can trade back.
      { title: 'Après « coup de »', tier: 3, words: [w('Foudre'), w('Vent'), w('Main', [1]), w('Chapeau', [3])] },
      { title: 'Parties du corps', tier: 0, words: [w('Bras'), w('Dos'), w('Pied'), w('Coude')] },
      { title: 'Palindromes', tier: 2, words: [w('Kayak'), w('Radar'), w('Rotor'), w('Été')] },
      { title: 'Couvre-chefs', tier: 1, words: [w('Béret'), w('Feutre'), w('Canotier'), w('Panama')] },
    ],
  },
  {
    id: 'fr-d-2', level: 'difficile',
    families: [
      // Traps: « Vert » looks like a colour and « Verre » looks like tableware,
      // yet both belong to the 4 homophones of « ver » because families 1 and 2 already have 4 distinct items.
      { title: 'Homophones de « ver »', tier: 3, words: [w('Vert', [1]), w('Verre', [2]), w('Vers'), w('Vair')] },
      { title: 'Couleurs franches', tier: 0, words: [w('Rouge'), w('Bleu'), w('Jaune'), w('Noir')] },
      { title: 'Contenants de table', tier: 1, words: [w('Carafe'), w('Pichet'), w('Bol'), w('Tasse')] },
      { title: 'Ont une queue', tier: 2, words: [w('Comète'), w('Piano'), w('Cerise'), w('Renard')] },
    ],
  },
  {
    id: 'fr-d-3', level: 'difficile',
    families: [
      // Traps: « Loup » (forest animal), « Étoile » (space) and « Sel » (spice shelf) all tempt other families,
      // yet only together with « Brise » do they complete « Avant "de mer" » while the other three stay complete.
      { title: 'Avant « de mer »', tier: 3, words: [w('Étoile', [2]), w('Loup', [1]), w('Brise'), w('Sel', [3])] },
      { title: 'Animaux des bois', tier: 0, words: [w('Renard'), w('Cerf'), w('Blaireau'), w('Sanglier')] },
      { title: 'Astres et espace', tier: 1, words: [w('Planète'), w('Comète'), w('Lune'), w('Galaxie')] },
      { title: 'Condiments secs', tier: 2, words: [w('Poivre'), w('Cumin'), w('Safran'), w('Paprika')] },
    ],
  },
  {
    id: 'fr-d-4', level: 'difficile',
    families: [
      // Trap: « Farine » fits « Pour faire un gâteau », yet starts with the note FA to join DO/RÉ/MI (Dossier/Rémige/Mirage).
      { title: 'Débutent par une note', tier: 3, words: [w('Dossier'), w('Rémige'), w('Mirage'), w('Farine', [1])] },
      { title: 'Pour faire un gâteau', tier: 0, words: [w('Beurre'), w('Sucre'), w('Levure'), w('Œuf')] },
      { title: 'Mots de grammaire', tier: 1, words: [w('Sujet'), w('Verbe'), w('Nom'), w('Adjectif')] },
      { title: 'Reliefs côtiers', tier: 2, words: [w('Dune'), w('Récif'), w('Cap'), w('Crique')] },
    ],
  },
  {
    id: 'fr-d-5', level: 'difficile',
    families: [
      // Traps: « Nez » fits « Parties du visage » and « Poule » fits « Volailles »,
      // yet both complete the classic « pied-de-___ » family alongside « Biche » and « Mouton ».
      { title: 'Après « pied-de- »', tier: 3, words: [w('Biche'), w('Mouton'), w('Nez', [1]), w('Poule', [2])] },
      { title: 'Parties du visage', tier: 0, words: [w('Front'), w('Joue'), w('Menton'), w('Oreille')] },
      { title: 'Volailles de cour', tier: 1, words: [w('Canard'), w('Oie'), w('Dinde'), w('Coq')] },
      { title: 'Objets qui sonnent', tier: 2, words: [w('Cloche'), w('Réveil'), w('Gong'), w('Carillon')] },
    ],
  },
  {
    id: 'fr-d-6', level: 'difficile',
    families: [
      // Traps: « Seau » (garden), « Sceau » (old mail) and « Saut » (athletics) look natural in families 1–3,
      // yet they share the exact pronunciation « sô » with « Sot » to form the unique homophone quartet.
      { title: 'Se prononcent « sô »', tier: 3, words: [w('Seau', [1]), w('Sceau', [2]), w('Sot'), w('Saut', [3])] },
      { title: 'Outils du potager', tier: 0, words: [w('Bêche'), w('Râteau'), w('Binette'), w('Tuyau')] },
      { title: 'Courrier d’autrefois', tier: 1, words: [w('Lettre'), w('Timbre'), w('Plume'), w('Cire')] },
      { title: 'Épreuves d’athlétisme', tier: 2, words: [w('Course'), w('Relais'), w('Lancer'), w('Sprint')] },
    ],
  },
  {
    id: 'fr-d-7', level: 'difficile',
    families: [
      // Traps: « Bois » and « Paille » look like natural materials in family 1,
      // yet they are required for « Après "feu de" » because family 1 already holds 4 unmovable materials.
      { title: 'Après « feu de »', tier: 3, words: [w('Camp'), w('Bois', [1]), w('Joie'), w('Paille', [1])] },
      { title: 'Matières naturelles', tier: 0, words: [w('Pierre'), w('Argile'), w('Cuir'), w('Osier')] },
      { title: 'Objets de plage', tier: 1, words: [w('Serviette'), w('Parasol'), w('Pelle'), w('Seau')] },
      { title: 'Objets à dents', tier: 2, words: [w('Peigne'), w('Engrenage'), w('Scie'), w('Fourche')] },
    ],
  },
  {
    id: 'fr-d-8', level: 'difficile',
    families: [
      // Traps: « Avion » fits « Véhicules de voyage » and « Palais » fits « Grandes demeures »,
      // yet each literally has a wing (« aile ») to complete family 0 with « Moulin » and « Oiseau ».
      { title: 'Possèdent une aile', tier: 3, words: [w('Avion', [1]), w('Moulin'), w('Oiseau'), w('Palais', [2])] },
      { title: 'Véhicules de voyage', tier: 0, words: [w('Train'), w('Car'), w('Bateau'), w('Vélo')] },
      { title: 'Grandes demeures', tier: 1, words: [w('Château'), w('Villa'), w('Manoir'), w('Bastide')] },
      { title: 'Sur le plan de travail', tier: 2, words: [w('Poêle'), w('Marmite'), w('Couvercle'), w('Spatule')] },
    ],
  },
  {
    id: 'fr-d-9', level: 'difficile',
    families: [
      // Traps: « Chemin » fits « Voies de passage » and « Fil » fits « Couture »,
      // yet both precede « de fer » alongside « Main » and « Santé ».
      { title: 'Avant « de fer »', tier: 3, words: [w('Chemin', [1]), w('Fil', [2]), w('Main'), w('Santé')] },
      { title: 'Voies de passage', tier: 0, words: [w('Sentier'), w('Route'), w('Piste'), w('Allée')] },
      { title: 'Boîte à couture', tier: 1, words: [w('Aiguille'), w('Ciseaux'), w('Bouton'), w('Ruban')] },
      { title: 'Signes écrits', tier: 2, words: [w('Point'), w('Virgule'), w('Guillemet'), w('Tiret')] },
    ],
  },
  {
    id: 'fr-d-10', level: 'difficile',
    families: [
      // Traps: « Château » fits « Bâtiments anciens » and « Verre » fits « Matières claires »,
      // yet both precede « d’eau » alongside « Goutte » and « Jet ».
      { title: 'Avant « d’eau »', tier: 3, words: [w('Goutte'), w('Château', [1]), w('Verre', [2]), w('Jet')] },
      { title: 'Bâtiments anciens', tier: 0, words: [w('Manoir'), w('Donjon'), w('Tour'), w('Moulin')] },
      { title: 'Matières claires', tier: 1, words: [w('Cristal'), w('Plastique'), w('Mica'), w('Quartz')] },
      { title: 'Formes de nuages', tier: 2, words: [w('Cumulus'), w('Stratus'), w('Cirrus'), w('Nimbus')] },
    ],
  },
];

/**
 * 30 independently authored English boards (10 facile, 10 moyen, 10 difficile).
 * Crafted natively for English idioms, compounds and polysemy — never translated from French.
 */
export const BOARDS_EN: readonly BoardEntry[] = [
  // --- FACILE (10) ---
  {
    id: 'en-f-1', level: 'facile',
    families: [
      { title: 'Citrus fruits', tier: 0, words: [w('Lemon'), w('Lime'), w('Orange'), w('Pomelo')] },
      { title: 'Garden birds', tier: 1, words: [w('Robin'), w('Wren'), w('Finch'), w('Thrush')] },
      { title: 'Brass instruments', tier: 2, words: [w('Trumpet'), w('Horn'), w('Tuba'), w('Cornet')] },
      { title: 'Sewing supplies', tier: 3, words: [w('Thread'), w('Thimble'), w('Needle'), w('Bobbin')] },
    ],
  },
  {
    id: 'en-f-2', level: 'facile',
    families: [
      { title: 'Woodland trees', tier: 0, words: [w('Oak'), w('Beech'), w('Birch'), w('Maple')] },
      { title: 'Baking staples', tier: 1, words: [w('Flour'), w('Yeast'), w('Sugar'), w('Butter')] },
      { title: 'Water sports', tier: 2, words: [w('Rowing'), w('Sailing'), w('Surfing'), w('Diving')] },
      { title: 'Drawing tools', tier: 3, words: [w('Pencil'), w('Chalk'), w('Brush'), w('Marker')] },
    ],
  },
  {
    id: 'en-f-3', level: 'facile',
    families: [
      { title: 'Root vegetables', tier: 0, words: [w('Carrot'), w('Turnip'), w('Radish'), w('Parsnip')] },
      { title: 'Bicycle parts', tier: 1, words: [w('Pedal'), w('Chain'), w('Spoke'), w('Saddle')] },
      { title: 'Weather conditions', tier: 2, words: [w('Drizzle'), w('Frost'), w('Hail'), w('Breeze')] },
      { title: 'Natural fabrics', tier: 3, words: [w('Linen'), w('Tweed'), w('Silk'), w('Cotton')] },
    ],
  },
  {
    id: 'en-f-4', level: 'facile',
    families: [
      { title: 'Musical tempos', tier: 0, words: [w('Adagio'), w('Allegro'), w('Presto'), w('Largo')] },
      { title: 'Kitchen tools', tier: 1, words: [w('Whisk'), w('Ladle'), w('Grater'), w('Peeler')] },
      { title: 'Coastal sea life', tier: 2, words: [w('Starfish'), w('Lobster'), w('Urchin'), w('Clam')] },
      { title: 'Winter clothing', tier: 3, words: [w('Scarf'), w('Mitten'), w('Beanie'), w('Parka')] },
    ],
  },
  {
    id: 'en-f-5', level: 'facile',
    families: [
      { title: 'Kitchen herbs', tier: 0, words: [w('Basil'), w('Thyme'), w('Mint'), w('Sage')] },
      { title: 'Woodshop tools', tier: 1, words: [w('Plane'), w('Chisel'), w('Mallet'), w('Awl')] },
      { title: 'Shades of green', tier: 2, words: [w('Olive'), w('Emerald'), w('Moss'), w('Jade')] },
      { title: 'Ways to cook eggs', tier: 3, words: [w('Poach'), w('Fry'), w('Scramble'), w('Boil')] },
    ],
  },
  {
    id: 'en-f-6', level: 'facile',
    families: [
      { title: 'Flat polygons', tier: 0, words: [w('Square'), w('Diamond'), w('Pentagon'), w('Hexagon')] },
      { title: 'Dry pasta shapes', tier: 1, words: [w('Bowtie'), w('Elbow'), w('Orzo'), w('Rigatoni')] },
      { title: 'Sailing vessels', tier: 2, words: [w('Sloop'), w('Schooner'), w('Brig'), w('Ketch')] },
      { title: 'Parts of a book', tier: 3, words: [w('Spine'), w('Glossary'), w('Chapter'), w('Jacket')] },
    ],
  },
  {
    id: 'en-f-7', level: 'facile',
    families: [
      { title: 'Stone fruits', tier: 0, words: [w('Peach'), w('Plum'), w('Cherry'), w('Apricot')] },
      { title: 'Pond wildlife', tier: 1, words: [w('Frog'), w('Newt'), w('Carp'), w('Heron')] },
      { title: 'Dining tableware', tier: 2, words: [w('Plate'), w('Bowl'), w('Saucer'), w('Mug')] },
      { title: 'Lively dances', tier: 3, words: [w('Jig'), w('Reel'), w('Samba'), w('Mambo')] },
    ],
  },
  {
    id: 'en-f-8', level: 'facile',
    families: [
      { title: 'Cheese varieties', tier: 0, words: [w('Cheddar'), w('Stilton'), w('Gouda'), w('Feta')] },
      { title: 'Night wildlife', tier: 1, words: [w('Owl'), w('Badger'), w('Bat'), w('Fox')] },
      { title: 'Metals and alloys', tier: 2, words: [w('Bronze'), w('Pewter'), w('Brass'), w('Steel')] },
      { title: 'Punctuation marks', tier: 3, words: [w('Comma'), w('Colon'), w('Dash'), w('Period')] },
    ],
  },
  {
    id: 'en-f-9', level: 'facile',
    families: [
      { title: 'Meadow insects', tier: 0, words: [w('Beetle'), w('Moth'), w('Cricket'), w('Wasp')] },
      { title: 'Mountain landforms', tier: 1, words: [w('Ridge'), w('Peak'), w('Valley'), w('Pass')] },
      { title: 'String instruments', tier: 2, words: [w('Violin'), w('Harp'), w('Cello'), w('Banjo')] },
      { title: 'Cereal grains', tier: 3, words: [w('Wheat'), w('Oats'), w('Rye'), w('Barley')] },
    ],
  },
  {
    id: 'en-f-10', level: 'facile',
    families: [
      { title: 'Precious gems', tier: 0, words: [w('Ruby'), w('Sapphire'), w('Opal'), w('Topaz')] },
      { title: 'Everyday footwear', tier: 1, words: [w('Boot'), w('Sandal'), w('Slipper'), w('Loafer')] },
      { title: 'Public transit', tier: 2, words: [w('Tram'), w('Ferry'), w('Coach'), w('Subway')] },
      { title: 'Harbour fixtures', tier: 3, words: [w('Pier'), w('Quay'), w('Buoy'), w('Dock')] },
    ],
  },

  // --- MOYEN (10, polysemy bridges) ---
  {
    id: 'en-m-1', level: 'moyen',
    families: [
      // Trap: « Sole » looks like a flatfish for family 1, yet completes parts of a shoe.
      { title: 'Parts of a shoe', tier: 0, words: [w('Sole', [1]), w('Heel'), w('Tongue'), w('Eyelet')] },
      { title: 'Saltwater fish', tier: 1, words: [w('Cod'), w('Plaice'), w('Herring'), w('Mackerel')] },
      { title: 'Knots and bends', tier: 2, words: [w('Knot'), w('Hitch'), w('Loop'), w('Bend')] },
      { title: 'Warm spices', tier: 3, words: [w('Cumin'), w('Nutmeg'), w('Clove'), w('Ginger')] },
    ],
  },
  {
    id: 'en-m-2', level: 'moyen',
    families: [
      // Trap: « Seal » evokes the ocean mammal family, yet is a wax letter seal here.
      { title: 'Parts of a letter', tier: 0, words: [w('Stamp'), w('Margin'), w('Seal', [1]), w('Header')] },
      { title: 'Ocean mammals', tier: 1, words: [w('Whale'), w('Walrus'), w('Otter'), w('Dolphin')] },
      { title: 'Building stone', tier: 2, words: [w('Granite'), w('Slate'), w('Marble'), w('Limestone')] },
      { title: 'Sweet spreads', tier: 3, words: [w('Honey'), w('Marmalade'), w('Syrup'), w('Curd')] },
    ],
  },
  {
    id: 'en-m-3', level: 'moyen',
    families: [
      // Trap: « Leaf » looks like a plant part, yet means a page leaf in a book.
      { title: 'Parts of a volume', tier: 0, words: [w('Leaf', [1]), w('Spine'), w('Cover'), w('Index')] },
      { title: 'Parts of a plant', tier: 1, words: [w('Root'), w('Stem'), w('Petal'), w('Bud')] },
      { title: 'Bakery breads', tier: 2, words: [w('Bagel'), w('Loaf'), w('Roll'), w('Scone')] },
      { title: 'Winds and gusts', tier: 3, words: [w('Gust'), w('Squall'), w('Zephyr'), w('Breeze')] },
    ],
  },
  {
    id: 'en-m-4', level: 'moyen',
    families: [
      // Trap: « Nose » belongs to « Things that run » (a runny nose) rather than facial features.
      { title: 'Things that run', tier: 0, words: [w('River'), w('Nose', [1]), w('Clock'), w('Engine')] },
      { title: 'Parts of the face', tier: 1, words: [w('Chin'), w('Cheek'), w('Brow'), w('Lip')] },
      { title: 'Bench workshop', tier: 2, words: [w('Clamp'), w('File'), w('Vice'), w('Saw')] },
      { title: 'Soft cheeses', tier: 3, words: [w('Brie'), w('Ricotta'), w('Camembert'), w('Feta')] },
    ],
  },
  {
    id: 'en-m-5', level: 'moyen',
    families: [
      // Trap: « Saw » fits « Carpentry tools », yet completes « Things with teeth ».
      { title: 'Things with teeth', tier: 0, words: [w('Comb'), w('Gear'), w('Zip'), w('Saw', [1])] },
      { title: 'Carpentry tools', tier: 1, words: [w('Hammer'), w('Chisel'), w('Plane'), w('Drill')] },
      { title: 'Low air haze', tier: 2, words: [w('Fog'), w('Mist'), w('Haze'), w('Smog')] },
      { title: 'Dairy staples', tier: 3, words: [w('Milk'), w('Cream'), w('Butter'), w('Yogurt')] },
    ],
  },
  {
    id: 'en-m-6', level: 'moyen',
    families: [
      // Trap: « Sash » evokes clothing belts, yet is the sliding frame of a window.
      { title: 'Parts of a window', tier: 0, words: [w('Pane'), w('Sash', [1]), w('Sill'), w('Frame')] },
      { title: 'Worn accessories', tier: 1, words: [w('Belt'), w('Scarf'), w('Tie'), w('Apron')] },
      { title: 'Edible tree nuts', tier: 2, words: [w('Almond'), w('Walnut'), w('Pecan'), w('Hazel')] },
      { title: 'River wildlife', tier: 3, words: [w('Trout'), w('Beaver'), w('Otter'), w('Crane')] },
    ],
  },
  {
    id: 'en-m-7', level: 'moyen',
    families: [
      // Trap: « Onion » fits kitchen vegetables, yet completes things defined by rings.
      { title: 'Have natural rings', tier: 0, words: [w('Bell'), w('Tree'), w('Onion', [1]), w('Saturn')] },
      { title: 'Savoury greens', tier: 1, words: [w('Garlic'), w('Leek'), w('Celery'), w('Pea')] },
      { title: 'Theatre spaces', tier: 2, words: [w('Stage'), w('Box'), w('Stall'), w('Wings')] },
      { title: 'Soft quiet sounds', tier: 3, words: [w('Whisper'), w('Murmur'), w('Rustle'), w('Hum')] },
    ],
  },
  {
    id: 'en-m-8', level: 'moyen',
    families: [
      // Trap: « Guitar » looks like music instruments, yet has a neck like bottle, shirt and land.
      { title: 'Things with a neck', tier: 0, words: [w('Bottle'), w('Guitar', [1]), w('Shirt'), w('Land')] },
      { title: 'Music instruments', tier: 1, words: [w('Flute'), w('Drum'), w('Oboe'), w('Viola')] },
      { title: 'Writing desk items', tier: 2, words: [w('Lamp'), w('Tray'), w('Blotter'), w('Ruler')] },
      { title: 'Autumn earth tones', tier: 3, words: [w('Amber'), w('Russet'), w('Ochre'), w('Copper')] },
    ],
  },
  {
    id: 'en-m-9', level: 'moyen',
    families: [
      // Trap: « Moon » evokes night sky objects, yet pairs with « light » (moonlight).
      { title: 'Before « light »', tier: 0, words: [w('Moon', [1]), w('Day'), w('Spot'), w('Head')] },
      { title: 'Night sky bodies', tier: 1, words: [w('Star'), w('Comet'), w('Planet'), w('Nebula')] },
      { title: 'Garden blooms', tier: 2, words: [w('Tulip'), w('Daisy'), w('Lily'), w('Poppy')] },
      { title: 'Italian pasta', tier: 3, words: [w('Farfalle'), w('Penne'), w('Ravioli'), w('Gnocchi')] },
    ],
  },
  {
    id: 'en-m-10', level: 'moyen',
    families: [
      // Trap: « Yoke » evokes farm equipment, yet is also the shoulder panel of a shirt.
      { title: 'Parts of a shirt', tier: 0, words: [w('Collar'), w('Cuff'), w('Hem'), w('Yoke', [1])] },
      { title: 'Seen on a farm', tier: 1, words: [w('Plough'), w('Barn'), w('Silo'), w('Trough')] },
      { title: 'Classic ink hues', tier: 2, words: [w('Sepia'), w('Indigo'), w('Slate'), w('Teal')] },
      { title: 'Warm soup styles', tier: 3, words: [w('Broth'), w('Bisque'), w('Chowder'), w('Gumbo')] },
    ],
  },

  // --- DIFFICILE (10, every board documents its trap word(s) and why they belong elsewhere) ---
  {
    id: 'en-d-1', level: 'difficile',
    families: [
      // Trap: « Key » fits « Inside a lock », yet completes « ___stone » (keystone)
      // because lock parts already hold 4 unmovable items.
      { title: 'Before « stone »', tier: 3, words: [w('Corner'), w('Cobble'), w('Key', [1]), w('Touch')] },
      { title: 'Inside a lock', tier: 0, words: [w('Bolt'), w('Latch'), w('Pin'), w('Spring')] },
      { title: 'Silent greetings', tier: 1, words: [w('Wave'), w('Nod'), w('Bow'), w('Smile')] },
      { title: 'Compass elements', tier: 2, words: [w('Needle'), w('Dial'), w('Case'), w('North')] },
    ],
  },
  {
    id: 'en-d-2', level: 'difficile',
    families: [
      // Traps: « Gull » (coastal birds), « Breeze » (gentle winds) and « Weed » (garden plants)
      // each belong to « After "sea" » to keep families 1, 2 and 3 uniquely packed.
      { title: 'After « sea »', tier: 3, words: [w('Shell'), w('Weed', [3]), w('Gull', [1]), w('Breeze', [2])] },
      { title: 'Coastal birds', tier: 0, words: [w('Puffin'), w('Tern'), w('Plover'), w('Gannet')] },
      { title: 'Gentle winds', tier: 1, words: [w('Draft'), w('Zephyr'), w('Trade'), w('Mistral')] },
      { title: 'Garden foliage', tier: 2, words: [w('Fern'), w('Ivy'), w('Clover'), w('Moss')] },
    ],
  },
  {
    id: 'en-d-3', level: 'difficile',
    families: [
      // Traps: « Clip » fits desk items and « Cup » fits tableware,
      // yet both precede « board » (clipboard, cupboard) with « Key » and « Card ».
      { title: 'Before « board »', tier: 3, words: [w('Cup', [2]), w('Key'), w('Clip', [1]), w('Card')] },
      { title: 'Office desk items', tier: 0, words: [w('Stapler'), w('Folder'), w('Pencil'), w('Tape')] },
      { title: 'Tableware pieces', tier: 1, words: [w('Saucer'), w('Plate'), w('Bowl'), w('Dish')] },
      { title: 'Musical intervals', tier: 2, words: [w('Third'), w('Fifth'), w('Octave'), w('Unison')] },
    ],
  },
  {
    id: 'en-d-4', level: 'difficile',
    families: [
      // Traps: « Violin » fits string instruments and « Nose » fits facial features,
      // yet each literally possesses a bridge alongside « Tooth » and « River ».
      { title: 'Have a bridge', tier: 3, words: [w('Violin', [1]), w('Nose', [2]), w('Tooth'), w('River')] },
      { title: 'String instruments', tier: 0, words: [w('Harp'), w('Cello'), w('Lute'), w('Guitar')] },
      { title: 'Facial features', tier: 1, words: [w('Brow'), w('Chin'), w('Cheek'), w('Ear')] },
      { title: 'Digging tools', tier: 2, words: [w('Spade'), w('Trowel'), w('Hoe'), w('Fork')] },
    ],
  },
  {
    id: 'en-d-5', level: 'difficile',
    families: [
      // Traps: « Clock » fits timepieces and « Frame » fits museum fixtures,
      // yet both precede « work » (clockwork, framework) with « Patch » and « Field ».
      { title: 'Before « work »', tier: 3, words: [w('Patch'), w('Clock', [1]), w('Frame', [2]), w('Field')] },
      { title: 'Timepieces', tier: 0, words: [w('Watch'), w('Sundial'), w('Timer'), w('Pendulum')] },
      { title: 'Gallery fixtures', tier: 1, words: [w('Plinth'), w('Case'), w('Light'), w('Rail')] },
      { title: 'Shades of blue', tier: 2, words: [w('Cobalt'), w('Navy'), w('Azure'), w('Indigo')] },
    ],
  },
  {
    id: 'en-d-6', level: 'difficile',
    families: [
      // Traps: « Kayak » fits small boats and « Level » fits carpenter gauges,
      // yet both are palindromes alongside « Radar » and « Civic ».
      { title: 'Palindromes', tier: 3, words: [w('Kayak', [1]), w('Radar'), w('Level', [2]), w('Civic')] },
      { title: 'Small boats', tier: 0, words: [w('Canoe'), w('Skiff'), w('Dinghy'), w('Punt')] },
      { title: 'Carpenter gauges', tier: 1, words: [w('Plumb'), w('Square'), w('Bevel'), w('Rule')] },
      { title: 'Wild berries', tier: 2, words: [w('Currant'), w('Bilberry'), w('Bramble'), w('Elder')] },
    ],
  },
  {
    id: 'en-d-7', level: 'difficile',
    families: [
      // Traps: « Redwood » fits woodland trees and « Bluebell » fits spring flowers,
      // yet both begin with a colour word alongside « Greyhound » and « Whitewash ».
      { title: 'Start with a colour', tier: 3, words: [w('Bluebell', [2]), w('Redwood', [1]), w('Greyhound'), w('Whitewash')] },
      { title: 'Woodland trees', tier: 0, words: [w('Birch'), w('Cedar'), w('Larch'), w('Spruce')] },
      { title: 'Spring flowers', tier: 1, words: [w('Crocus'), w('Snowdrop'), w('Daisy'), w('Primrose')] },
      { title: 'Bakery treats', tier: 2, words: [w('Scone'), w('Muffin'), w('Tart'), w('Strudel')] },
    ],
  },
  {
    id: 'en-d-8', level: 'difficile',
    families: [
      // Traps: « Cow » fits farm animals and « Door » fits parts of a room,
      // yet both precede « bell » (cowbell, doorbell) with « Blue » and « Hand ».
      { title: 'Before « bell »', tier: 3, words: [w('Door', [2]), w('Blue'), w('Hand'), w('Cow', [1])] },
      { title: 'Farm animals', tier: 0, words: [w('Sheep'), w('Goat'), w('Duck'), w('Pig')] },
      { title: 'Parts of a room', tier: 1, words: [w('Wall'), w('Floor'), w('Ceiling'), w('Window')] },
      { title: 'Classic knots', tier: 2, words: [w('Reef'), w('Clove'), w('Bowline'), w('Hitch')] },
    ],
  },
  {
    id: 'en-d-9', level: 'difficile',
    families: [
      // Traps: « Hat » fits headwear and « Tooth » fits parts of the mouth,
      // yet all four words in family 0 literally possess a crown.
      { title: 'Have a crown', tier: 3, words: [w('Tooth', [2]), w('Hat', [1]), w('Tree'), w('Watch')] },
      { title: 'Headwear', tier: 0, words: [w('Cap'), w('Beret'), w('Bonnet'), w('Hood')] },
      { title: 'Mouth anatomy', tier: 1, words: [w('Gum'), w('Tongue'), w('Palate'), w('Jaw')] },
      { title: 'Mountain dips', tier: 2, words: [w('Col'), w('Gap'), w('Notch'), w('Saddle')] },
    ],
  },
  {
    id: 'en-d-10', level: 'difficile',
    families: [
      // Traps: « Back » fits book parts and « Trail » fits paths and tracks,
      // yet both follow « paper » (paperback, papertrail) alongside « Weight » and « Clip ».
      { title: 'After « paper »', tier: 3, words: [w('Weight'), w('Trail', [2]), w('Clip'), w('Back', [1])] },
      { title: 'Parts of a book', tier: 0, words: [w('Spine'), w('Cover'), w('Page'), w('Index')] },
      { title: 'Paths and tracks', tier: 1, words: [w('Lane'), w('Path'), w('Route'), w('Alley')] },
      { title: 'Woven fabrics', tier: 2, words: [w('Denim'), w('Felt'), w('Flannel'), w('Velvet')] },
    ],
  },
];
