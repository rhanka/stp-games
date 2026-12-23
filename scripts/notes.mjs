// @ts-check
// Reads what the host needs to know of a version, for release.yml: docs/releases/<version>.md, three lines explained in docs/RELEASE.md.
// Usage: `VERSION=1.2.3 node scripts/notes.mjs`, Node only. Writes them in the output `notes`, as one JSON string: the text is data, never a command.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {string} directory
 * @param {string} version
 * @returns {string} the three lines
 */
export function readNotes(directory, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Not a version: ${version}`);
  const file = `${version}.md`;
  let text;
  try {
    text = readFileSync(join(directory, file), 'utf8');
  } catch {
    throw new Error(`docs/releases/${file} cannot be read: see docs/RELEASE.md`);
  }
  const lines = text.replace(/\n$/, '').split('\n');
  if (lines.length !== 3 || lines.some((line) => line.trim() === '')) throw new Error(`docs/releases/${file} must have three lines, none of them empty`);
  if (lines.some((line) => /[\p{Cc}\u2028\u2029]/u.test(line))) throw new Error(`docs/releases/${file} has a control character`);
  return lines.join('\n');
}

if (process.argv[1] === import.meta.filename) {
  try {
    const notes = readNotes(join(import.meta.dirname, '../docs/releases'), process.env.VERSION ?? '');
    console.log('The three lines for the host are there');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `notes=${JSON.stringify(notes)}\n`);
  } catch (error) {
    console.log(`::error::${/** @type {Error} */ (error).message}`);
    process.exitCode = 1;
  }
}
