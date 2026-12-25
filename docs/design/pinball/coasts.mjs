/**
 * The coasts of the map of the third table, drawn by hand: longitude and latitude of each point, in even degrees, around each land, clockwise on a map with the north at the top.
 * `node coasts.mjs` prints them as src/games/flipper/scenes/eighty-days.paint.ts keeps them: the first point, then one letter for each step.
 */
export const COASTS = [
  // Europe and Asia
  ['e3b45c', [-8, 38, -8, 44, -2, 44, -4, 48, 8, 58, 20, 54, 30, 60, 22, 62, 26, 66, 14, 56, 6, 62, 28, 72, 40, 68, 68, 70, 100, 78, 130, 72, 190, 66, 164, 60, 158, 52, 160, 62, 142, 58, 136, 44, 130, 42, 130, 36, 126, 40, 118, 38, 122, 38, 120, 26, 108, 22, 110, 14, 106, 10, 100, 14, 104, 2, 92, 22, 80, 16, 78, 8, 72, 22, 50, 30, 52, 26, 60, 22, 52, 16, 44, 14, 34, 30, 36, 36, 28, 38, 28, 40, 42, 42, 38, 46, 24, 38, 14, 46, 18, 40, 16, 38, 10, 44, -2, 38]],
  // Africa
  ['cf7a45', [-6, 36, 10, 38, 12, 34, 20, 32, 32, 32, 44, 12, 52, 12, 40, -2, 40, -14, 34, -26, 28, -32, 18, -34, 12, -16, 14, -8, 10, 4, -4, 6, -12, 8, -16, 16, -8, 32]],
  // North America
  ['7fa264', [-168, 66, -156, 72, -114, 68, -94, 70, -90, 72, -80, 68, -94, 60, -80, 52, -76, 62, -56, 52, -66, 50, -64, 46, -80, 32, -80, 26, -82, 30, -96, 28, -96, 22, -90, 18, -86, 22, -88, 16, -78, 8, -84, 10, -104, 20, -122, 38, -134, 58, -152, 60, -160, 56, -164, 62]],
  // South America
  ['c9857c', [-78, 8, -72, 12, -50, 2, -34, -6, -38, -14, -54, -34, -72, -34, -70, -18, -76, -14, -80, -4]],
  // Greenland
  ['f2efe2', [-44, 60, -68, 76, -34, 84, -18, 80, -22, 72, -38, 66]],
  // Australia
  ['d8a3a0', [114, -22, 130, -12, 142, -16, 142, -10, 146, -18, 154, -26, 150, -34, 138, -34, 116, -34]],
  // Great Britain
  ['b5473a', [-2, 54, -2, 60, 2, 52, -6, 50]],
  // Japan
  ['b5473a', [140, 40, 142, 46, 146, 44, 142, 36, 136, 34, 130, 32]],
  // Madagascar
  ['cf7a45', [44, -20, 50, -12, 48, -24]],
];
/** The letter O is no step at all; each letter after it is two degrees more. */
export const letters = ([color, places]) => [color, places[0], places[1], places.slice(2).map((value, i) => String.fromCharCode(79 + (value - places[i]) / 2)).join('')];
if (process.argv[1] === import.meta.filename) for (const land of COASTS) console.log(`  ${JSON.stringify(letters(land))},`);
