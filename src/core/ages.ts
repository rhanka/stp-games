/** The bands of age, from the youngest: docs/AGES.md. The words of the page are in src/shell/catalogue/texts.ts. */
export const AGES = ['3-6', '7-10', '11-14', '15'] as const;
export type Age = (typeof AGES)[number];
