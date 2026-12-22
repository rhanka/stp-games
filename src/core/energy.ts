/** How lively a game is, from the calmest: what the time limits of the parents are about. */
export const ENERGIES = ['calm', 'lively', 'very-lively'] as const;
export type Energy = (typeof ENERGIES)[number];
