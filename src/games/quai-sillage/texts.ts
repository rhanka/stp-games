import { spoken } from "../../core/i18n";
import type { Words } from "../../core/words";

const fr = {
  title: "Sillage de minuit",
  summary: "Défie un rival sur les quais détrempés.",
  learning: "Ajuster sa vitesse avant un virage et choisir où dépasser.",
  rules: [
    "Un tour de 400 m. Franchis la ligne avant ton rival.",
    "Ta voiture accélère toute seule. Freine avant le virage.",
    "Garde ta réserve de nitro pour une ligne droite.",
    ["Touche les chevrons pour tourner.", "Tourne avec ← →, freine avec ↓, utilise la nitro avec Espace."],
  ] as Words[],
  quality: "Qualité graphique",
  tiers: { auto: "Automatique", low: "Légère", medium: "Équilibrée", high: "Détaillée" },
  position: "POSITION",
  time: "CHRONO",
  units: "km/h",
  nitro: "NITRO",
  brake: "FREIN",
  go: "Départ",
  bend: "Virage",
  grid: "Sur la grille",
  place: (rank: number) => `Position ${rank} sur 2`,
  finish: (rank: number, time: string) => rank === 1 ? `Victoire en ${time}` : `Deuxième en ${time}`,
  car: "Voiture",
  roadTypes: { ternik: "Compacte sportive", orvane: "Berline sportive", "cadrin-gt": "Coupé grand tourisme",
    sorell: "Berline de luxe", ioneve: "Berline électrique" },
  prototype: (name: string) => `Prototype ${name}`,
  loading: "Chargement de la voiture…",
  unavailable: "Modèle indisponible",
  modified: "Modèle modifié",
};

const en: typeof fr = {
  title: "Midnight Wake",
  summary: "Race a rival along the rain-soaked docks.",
  learning: "Adjust your speed before a bend and choose where to overtake.",
  rules: [
    "One 400 m lap. Cross the line ahead of your rival.",
    "Your car accelerates on its own. Brake before the bend.",
    "Save your nitrous for a straight.",
    ["Touch the chevrons to steer.", "Use ← → to steer, ↓ to brake and Space for nitrous."],
  ],
  quality: "Graphics",
  tiers: { auto: "Automatic", low: "Light", medium: "Balanced", high: "Detailed" },
  position: "RANK",
  time: "TIME",
  units: "km/h",
  nitro: "BOOST",
  brake: "BRAKE",
  go: "GO",
  bend: "Bend",
  grid: "On the grid",
  place: (rank) => `Position ${rank} of 2`,
  finish: (rank, time) => rank === 1 ? `You won in ${time}` : `Second in ${time}`,
  car: "Car",
  roadTypes: { ternik: "Hot hatch", orvane: "Sport sedan", "cadrin-gt": "Grand tourer",
    sorell: "Executive sedan", ioneve: "Electric fastback" },
  prototype: (name) => `${name} prototype`,
  loading: "Loading car…",
  unavailable: "Model unavailable",
  modified: "Modified model",
};

export const texts = spoken({ fr, en });
export { en, fr };
