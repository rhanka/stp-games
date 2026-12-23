// Runs when the site is built: the shaders of the 3D part and of the drawn boxes lose their comments, their indentation and the spaces around their signs, which a minifier leaves inside a text.
import type { Plugin } from 'vite';

/**
 * The same file for the browser. Lines stay lines: the renderer reads the names of the uniforms line by line. No text of the file holds `//`.
 * Two signs of `+` and `-` stay apart, since `a - -b` is not `a--b`, and so do the words of a line that starts with `#`, where a space parts the name from its value.
 */
export const withoutNotes = (code: string) => code.replace(/[ \t]*\/\/.*$/gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n')
  .replace(/^(?!.*#).*$/gm, (line) => line.replace(/ *([*/=<>?:,;{}()|&!]) */g, '$1').replace(/(?<![-+]) *([-+]) *(?![-+ ])/g, '$1'));

/** In the build only, before the types are taken out. */
export function leanShaders(): Plugin {
  return {
    name: 'stp-games:shaders',
    apply: 'build',
    enforce: 'pre',
    transform: (code, id) => (/\/src\/(gl3d\/shaders|shell\/catalogue\/solidShaders)\.ts$/.test(id) ? { code: withoutNotes(code), map: null } : null),
  };
}
