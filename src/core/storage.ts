// The browser's entries, including the names understood by earlier releases.
export type GridEntry = 'le-code-des-coquillages' | 'les-bassins' | 'les-toits-en-vue' | 'tableau-cache' | 'un-chat-par-jardin' | 'une-cabane-par-arbre';
export type TileEntry = 'bloc-qui-roule' | 'bonne-nuit-la-maison' | 'caisses-au-quai' | 'dernier-pion' | 'la-barque-coincee' | 'sur-la-glace';
type GameEntry = 'cube' | 'echecs' | 'degringolade' | 'degringolade.choices' | 'ecris-et-hop'
  | 'petit-saut' | 'petit-saut.2' | 'petit-saut.2.spare' | 'poudre-d-escampette';
type ProfileEntry = GridEntry | TileEntry | GameEntry
  | 'saved' | 'levels' | 'results' | 'result-stars' | 'learning' | 'opinions' | 'ratings' | 'catalogue' | 'age' | 'voice' | 'place';
type DeviceEntry = 'language' | 'sound' | `image.${string}` | 'view' | '3d-quality' | 'reloaded' | 'account' | 'voice-playback';

export const slotPattern = /^[0-9a-f]{32}$/;
export const slotPrefix = 'stp-games.slot.';
export const slotMarker = (id: string) => slotPrefix + id;
export const slotSelection = 'stp-games.active-slot';

export const localStore = () => globalThis.window?.localStorage ?? globalThis.localStorage;
export const tabStore = () => globalThis.sessionStorage;

function currentSlot(): string {
  if (new URLSearchParams(globalThis.location?.search).get('debug') !== 'spaces') return '';
  try {
    const id = tabStore().getItem(slotSelection) ?? '';
    return slotPattern.test(id) ? id : '';
  } catch {
    return '';
  }
}
/** The document keeps this identity for its entire life, including its last saves on navigation. */
export const slot = currentSlot();
const namespace = slot ? slotMarker(slot) + '.' : '';

export const profileKey = (entry: ProfileEntry) => namespace + 'stp-games.' + entry;
export const deviceKey = (entry: DeviceEntry) => 'stp-games.' + entry;

function scoped(store: () => Storage): () => Storage {
  if (!slot) return store;
  const live = () => localStore().getItem(slotMarker(slot)) === '1';
  return () => {
    if (!live()) throw new Error('Profile space is unavailable');
    return new Proxy(store(), {
      get(target, member) {
        if (member === 'setItem') return (key: string, value: string) => {
          if (!live()) throw new Error('Profile space is unavailable');
          target.setItem(key, value);
          // Removal in another tab can race with the write.
          if (!live()) target.removeItem(key);
        };
        const value = Reflect.get(target, member, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  };
}

export const profileStore = scoped(localStore);
export const profileTabStore = scoped(tabStore);

/** The first screen needs all cards when there is a choice on the device or in this space. */
export function hasStoredChoices(): boolean {
  try {
    return [...Object.keys(localStore()), ...Object.keys(tabStore())].some(key =>
      key.startsWith(slotPrefix) ? !!slot && key.startsWith(namespace) :
        /^stp-games\b(?!\.reloaded$)/.test(key) && key !== deviceKey('language') && key !== slotSelection);
  } catch {
    return false;
  }
}
