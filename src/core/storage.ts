// The browser's entries, including the names understood by earlier releases.
export type GridEntry = 'le-code-des-coquillages' | 'les-bassins' | 'les-toits-en-vue' | 'tableau-cache' | 'un-chat-par-jardin' | 'une-cabane-par-arbre';
export type TileEntry = 'bloc-qui-roule' | 'bonne-nuit-la-maison' | 'caisses-au-quai' | 'dernier-pion' | 'la-barque-coincee' | 'sur-la-glace';
type GameEntry = 'cube' | 'echecs' | 'degringolade' | 'degringolade.choices' | 'ecris-et-hop'
  | 'petit-saut' | 'petit-saut.2' | 'petit-saut.2.spare' | 'poudre-d-escampette';
type ProfileEntry = GridEntry | TileEntry | GameEntry
  | 'saved' | 'levels' | 'results' | 'result-stars' | 'learning' | 'opinions' | 'ratings' | 'catalogue' | 'age' | 'voice' | 'place';
type DeviceEntry = 'language' | 'sound' | `image.${string}` | 'view' | '3d-quality' | 'reloaded' | 'account' | 'voice-playback' | 'play-count';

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

export const defaultProfileKey = (entry: ProfileEntry) => 'stp-games.' + entry;
export const profileKey = (entry: ProfileEntry) => namespace + defaultProfileKey(entry);
export const deviceKey = (entry: DeviceEntry) => 'stp-games.' + entry;

export type StorageEntries = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function scoped(store: () => Storage): () => StorageEntries {
  if (!slot) return store;
  const live = () => localStore().getItem(slotMarker(slot)) === '1';
  const check = () => {
    if (!live()) throw new Error('Profile space is unavailable');
  };
  return () => {
    check();
    const target = store();
    return {
      getItem: target.getItem.bind(target),
      removeItem: target.removeItem.bind(target),
      setItem(key, value) {
        check();
        target.setItem(key, value);
        // Removal in another tab can race with the write.
        if (!live()) target.removeItem(key);
      },
    };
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
