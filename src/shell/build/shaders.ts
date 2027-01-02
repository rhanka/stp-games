// Runs when the site is built: the shaders of the 3D part and of the drawn boxes lose their comments, their indentation and the spaces around their signs, which a minifier leaves inside a text.
import type { Plugin } from 'vite';

/**
 * The same file for the browser, without any comment. Lines stay lines: the renderer reads the names of the uniforms line by line. What comes first counts: a `/*` or a `//` between quotes stays, and so does what follows a `/*` in a comment of one line.
 * Two signs of `+` and `-` stay apart, since `a - -b` is not `a--b`, and so do the words of a line that starts with `#`, where a space parts the name from its value.
 */
export const withoutNotes = (code: string) => code.replace(/('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|\/\*[\s\S]*?\*\/|[ \t]*\/\/.*$/gm, '$1').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n')
  .replace(/^(?!.*#).*$/gm, (line) => line.replace(/ *([*/=<>?:,;{}()|&!]) */g, '$1').replace(/(?<![-+]) *([-+]) *(?![-+ ])/g, '$1'));

const shortNumbers = (shader: string) => shader.replace(/(?<=\d\.)0+(?!\d)/g, '').replace(/(?<![\w.])0(?=\.\d)/g, '');

// Keep names used by the renderer and by the games that extend these shaders.
const sceneInternals = 'billboard spray local direction axis time shell glint alpha angle edge inside bands paint spin billow curls envelope density cell vMotion vHt vSh vDp vHa vPl'.split(' ');
const sceneNames = new Map(sceneInternals.map((name, i) => [name, String.fromCharCode(65 + i)]));

/** Keep the uniform declarations and preprocessor directives on their own lines. */
const compactSceneShader = (shader: string) => shortNumbers(shader)
  .replace(/(?<![.\w])\b[a-zA-Z]\w*\b/g, (word) => sceneNames.get(word) ?? word)
  .replace(/^(?!#|\$\{)([^\n]*[;{}])\n(?!uniform |#|\$\{|`)/gm, '$1');

/**
 * Shorter still, for a script whose shaders stand whole in their texts and whose code knows them by their uniforms alone: these keep their names, with
 * what the vertices give. The others take one letter, the same one in the whole file, since a name goes from a shader to the next one. `1.0` becomes `1.`, and only the first line, `#version`, stays a line.
 */
export function shortened(code: string): string {
  const text = (code.match(WHOLE) ?? []).join('\n');
  const uniforms = [...text.matchAll(/\buniform \w+ (\w+)/g)].map(([, name]) => name);
  const names = [...new Set([...text.matchAll(/(?<!\bin )\b(?:bool|int|float|vec[234]|mat[34]) (\w{3,})/g)].map(([, name]) => name))].filter((name) => !uniforms.includes(name));
  if (names.length > 26 || /\b[A-Z]\b/.test(text)) throw new Error('The shaders have too many names for the letters');
  return code.replace(WHOLE, (shader) => shortNumbers(shader
    .replace(/(?<!\.)\b[a-zA-Z]\w+/g, (word) => (names.includes(word) ? String.fromCharCode(65 + names.indexOf(word)) : word)))
    .replace(/(?<=[;{}])\n/g, ''));
}

/** Files with some whole shaders among their code: only these are made lean. shaders.test.ts finds a file that is missing here. No path between quotes: e2e/graph.ts would take it for a use of the file by every page. The engine files of the package are already lean; the same pass leaves them unchanged. */
export const AMONG_CODE = /\/src\/gl3d\/(fluid|scaled)\.ts$|\/@sentropic\/scene\/dist\/(canvas|fluid|scaled|shaders)\.js$/;
/** A file whose texts are pieces of shader, put into a whole one when the page runs. Its texts alone are made lean: its patterns look for a space that may be there, and must keep it. */
export const PIECES = /\/src\/(games\/(flipper\/(?:order3d|steel3d)|quai-sillage\/shaders|(?:par-les-cornes|poudre-d-escampette)\/descent\/(?:render|snowShader))|gl3d\/wcr1\/atlasShaders)\.ts$/;
/** A shader from its first line to its last one. */
const WHOLE = /`#version[^`]*`/g;

/** In the build only, before the types are taken out. */
export function leanShaders(): Plugin {
  return {
    name: 'stp-games:shaders',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/gl3d/shaders.ts')) return { code: withoutNotes(code).replace(/`[^`]*`/g, compactSceneShader), map: null };
      if (AMONG_CODE.test(id)) return { code: code.replace(WHOLE, withoutNotes), map: null };
      if (PIECES.test(id)) return { code: code.replace(/`[^`]*`/g, withoutNotes), map: null };
      return id.endsWith('/src/shell/catalogue/solidShaders.ts') ? { code: shortened(withoutNotes(code)), map: null } : null;
    },
  };
}
