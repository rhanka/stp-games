import { language } from '../../../core/i18n';
import { EVENING, type Mood } from '../../../gl3d/moods';
import type { Sites } from '../parts/streets/part';

/** Local driving and capture controls. Only the review server calls this. */
export function localReview(search = globalThis.location?.search) {
  const params = new URLSearchParams(search);
  const key = params.get('paris') ?? '';
  const facade = params.get('facade');
  const french = language === 'fr';
  const names: Record<string, string> = {
    opera: french ? 'Opéra' : 'Opera', iles: french ? 'Les Îles' : 'The Islands',
    montmartre: 'Montmartre', invalides: 'Invalides',
  };
  const choice = Object.hasOwn(names, key) ? { value: 'paris-' + key, label: names[key] } : undefined;
  const typical = choice && facade === 'B';
  const night: Mood | undefined = params.get('debug') === 'kart-race-night' ? {
    ...EVENING,
    pool: undefined,
    key: { direction: [-0.46, 0.60, 0.68], color: [1.25, 1.10, 1.45], soft: 0.12 },
    backdrop: { top: [0.018, 0.027, 0.063], middle: [0.064, 0.095, 0.17], bottom: [0.035, 0.049, 0.08], horizon: 0.57 },
  } : undefined;
  return {
    choice, night, typical,
    async sites(id: string, base: Sites) {
      if (facade === 'A' || facade === 'B' || id !== 'paris-' + key || (!choice && key !== 'etoile')) return base;
      const { detail } = await import('../detail/load');
      return detail(key, base);
    },
    etoile: key === 'etoile' && (facade === 'A' || facade === 'B') ? facade === 'B' : undefined,
    credit: typical ? ' · B · ' + (french ? 'Fenêtres types, non relevées' : 'Typical windows, not surveyed') : '',
    parts: choice ? [choice.value, choice.value + '-0', choice.value + '-1',
      ...(key === 'montmartre' ? [choice.value + '-2'] : []), choice.value + '-sites'] : [],
  };
}
