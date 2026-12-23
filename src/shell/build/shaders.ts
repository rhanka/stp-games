// Runs when the site is built: the shaders of the 3D part lose their comments and their indentation, which a minifier leaves inside a text.
import type { Plugin } from 'vite';

/** The same file for the browser. Lines stay lines: the renderer reads the names of the uniforms line by line. No text of the file holds `//`. */
export const withoutNotes = (code: string) => code.replace(/[ \t]*\/\/.*$/gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');

/** In the build only, before the types are taken out. */
export function leanShaders(): Plugin {
  return {
    name: 'stp-games:shaders',
    apply: 'build',
    enforce: 'pre',
    transform: (code, id) => (id.endsWith('/src/gl3d/shaders.ts') ? { code: withoutNotes(code), map: null } : null),
  };
}
