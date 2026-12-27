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
const debugSpaces = new URLSearchParams(globalThis.location?.search).get('debug') === 'spaces';

function currentSlot(): string {
  if (!debugSpaces) return '';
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

let onWriteFailure: (() => void) | undefined;

/** A switch can flush several stores whose callers normally keep failed writes for the visit. */
export function checkProfileWrites(run: () => void): boolean {
  const previous = onWriteFailure;
  let kept = true;
  onWriteFailure = () => {
    kept = false;
    previous?.();
  };
  try {
    run();
    return kept;
  } catch (error) {
    if (kept) throw error;
    return false;
  } finally {
    onWriteFailure = previous;
  }
}

function scoped(store: () => Storage): () => StorageEntries {
  const live = () => !slot || localStore().getItem(slotMarker(slot)) === '1';
  const check = () => {
    if (!live()) throw new Error('Profile space is unavailable');
  };
  const open = () => {
    check();
    return store();
  };
  const write = (key: string, value: string | null) => {
    try {
      const target = open();
      if (value === null) target.removeItem(key);
      else target.setItem(key, value);
      // Removal in another tab can race with the write of a slot entry.
      if (value !== null && slot && key.startsWith(namespace) && !live()) target.removeItem(key);
      if (onWriteFailure && target.getItem(key) !== value) onWriteFailure();
    } catch (error) {
      onWriteFailure?.();
      throw error;
    }
  };
  return () => {
    if (!debugSpaces && !onWriteFailure) return store();
    try {
      const target = open();
      return {
        getItem(key) {
          try {
            return target.getItem(key);
          } catch (error) {
            onWriteFailure?.();
            throw error;
          }
        },
        removeItem: key => write(key, null),
        setItem: write,
      };
    } catch (error) {
      onWriteFailure?.();
      throw error;
    }
  };
}

export const profileStore = scoped(localStore);
export const profileTabStore = scoped(tabStore);

export function hasAddedSlots(): boolean {
  try {
    const store = localStore();
    return Object.keys(store).some(key => key.startsWith(slotPrefix)
      && slotPattern.test(key.slice(slotPrefix.length)) && store.getItem(key) === '1');
  } catch {
    return false;
  }
}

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
