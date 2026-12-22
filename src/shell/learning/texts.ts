// Every text of the educational mode, in French and in English. Texts for a child say "tu", texts for an adult say "vous".


const fr = {
  // Catalogue
  tag: 'Éducatif',
  filter: 'Jeux éducatifs',
  noEducationalGame: 'Aucun jeu éducatif ne correspond à cette recherche.',
};

export type LearningTexts = typeof fr;

export const texts: Readonly<Record<'fr' | 'en', LearningTexts>> = {
  fr,
  en: {
    tag: 'Educational',
    filter: 'Educational games',
    noEducationalGame: 'No educational game matches this search.',
  },
};

/** The texts in the language of the interface: French for now. */
export const t = (): LearningTexts => texts.fr;
