import type { Translated } from '../core/i18n';

export interface LicencePage {
  readonly file: string;
  readonly label: string;
  readonly gamesAnchor: string;
  readonly gamesLabel: string;
  readonly noticesAnchor: string;
  readonly noticesLabel: string;
}

/** Offline bilingual licence and third-party notice pages emitted under `licences/` by `licencesBuild.ts`. */
export const licencePages = {
  fr: {
    file: 'licences/fr.html',
    label: 'Licences et avis de tiers',
    gamesAnchor: 'licence-jeux',
    gamesLabel: 'Licence des jeux',
    noticesAnchor: 'avis-tiers',
    noticesLabel: 'Avis et licences de tiers',
  },
  en: {
    file: 'licences/en.html',
    label: 'Licences and third-party notices',
    gamesAnchor: 'games-licence',
    gamesLabel: 'Games licence',
    noticesAnchor: 'third-party-notices',
    noticesLabel: 'Third-party notices',
  },
} satisfies Translated<LicencePage>;

/** Exact `.txt` copies emitted under `licences/` from repository files. */
export const LICENCE_TEXT_FILES = [
  ['licences/LICENSE.txt', 'LICENSE'],
  ['licences/LICENSE-APACHE.txt', 'LICENSE-APACHE'],
  ['licences/LICENSE-SOUNDS.txt', 'LICENSE-SOUNDS'],
  ['licences/LICENSE-GAMES.txt', 'LICENSE-GAMES'],
  ['licences/LICENCE-JEUX.fr.txt', 'LICENCE-JEUX.fr.md'],
  ['licences/NOTICE.txt', 'NOTICE'],
  ['licences/SPLIT.txt', 'SPLIT.md'],
  ['licences/CC-BY-4.0.txt', 'public/instrument-samples/headroom/LICENSE.txt'],
] as const;
