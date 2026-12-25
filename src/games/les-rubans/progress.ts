// One row per size starting at five. Append grids within a row, never renumber them.
function rows(text: string) {
  if (text.length > 2000) return [];
  if (/^v1:[01.]*$/.test(text)) return text.slice(3).split('.');
  // Original saves used 18 consecutive flags per size.
  return /^[01]+$/.test(text) ? text.match(/.{1,18}/g)! : [];
}

export const total = (text: string) => rows(text).join('').split('1').length - 1;

export function journey(side: number, text = '') {
  const all = rows(text);
  const index = side - 5;
  return {
    initial: total(text) ? text : '',
    done: (level: number) => all[index]?.[level] === '1',
    finish(level: number) {
      const row = all[index] ?? '';
      all[index] = row.slice(0, level).padEnd(level, '0') + '1' + row.slice(level + 1);
      const next = 'v1:' + all.join('.');
      return next.length <= 2000 ? next : text;
    },
  };
}
