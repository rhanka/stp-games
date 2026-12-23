import type { Plugin } from 'vite';
import { language, locale } from '../core/i18n.ts';

/** Reads `<commit> <seconds since the epoch>`, the time being the one of the commit. Null when it is unknown. */
function parseVersion(text: string | undefined): { commit: string; time: number } | null {
  const match = /^([0-9a-f]{7,40}) (\d{1,11})$/.exec(text?.trim() ?? '');
  return match && { commit: match[1].slice(0, 7), time: Number(match[2]) };
}

/**
 * Writes the version in the page, from the first text that holds one. Not in the scripts: their names hold a hash of
 * their content, so each publication would make every player download all of them again.
 */
export function versionMeta(...texts: (string | undefined)[]): Plugin {
  const version = texts.map(parseVersion).find((found) => found !== null);
  return {
    name: 'stp-games:version',
    transformIndexHtml: () =>
      version ? [{ tag: 'meta', attrs: { name: 'version', content: `${version.commit} ${version.time}` }, injectTo: 'head' }] : [],
  };
}

/** The version for the player, for example “Version cb3a4ca · 22 déc. 18:04”, in the time zone of the device. */
export function versionLine(text: string | undefined, timeZone?: string): string {
  const version = parseVersion(text);
  if (!version) return language === 'en' ? 'Development version' : 'Version développement';
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), { ...options, timeZone }).format(version.time * 1000);
  return `Version ${version.commit} · ${format({ day: 'numeric', month: 'short' })} ${format({ hour: '2-digit', minute: '2-digit' })}`;
}
