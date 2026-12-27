/** OR two strings of completion marks with the same slots. */
export const unionMarks = (a: string, b: string) => [...a].map((mark, i) => mark === '1' ? mark : b[i]).join('');
