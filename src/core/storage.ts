// The browser's entries, including the names understood by earlier releases.
export type GridEntry = 'le-code-des-coquillages' | 'les-bassins' | 'les-toits-en-vue' | 'tableau-cache' | 'un-chat-par-jardin' | 'une-cabane-par-arbre';
export type TileEntry = 'bloc-qui-roule' | 'bonne-nuit-la-maison' | 'caisses-au-quai' | 'dernier-pion' | 'la-barque-coincee' | 'sur-la-glace';
type GameEntry = 'cube' | 'echecs' | 'degringolade' | 'degringolade.choices' | 'ecris-et-hop'
  | 'petit-saut' | 'petit-saut.2' | 'petit-saut.2.spare' | 'poudre-d-escampette';
type ProfileEntry = GridEntry | TileEntry | GameEntry
  | 'saved' | 'levels' | 'results' | 'result-stars' | 'learning' | 'opinions' | 'ratings' | 'catalogue' | 'age' | 'voice' | 'place';
type DeviceEntry = 'language' | 'sound' | `image.${string}` | 'view' | '3d-quality' | 'reloaded' | 'account' | 'voice-playback' | 'play-count'
  | 'flipper.play-entitlement.v1';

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

let onAccessFailure: ((read: boolean) => void) | undefined;
const retries: (() => boolean)[] = [];

/** A switch can flush several stores whose callers normally keep failed writes for the visit. */
export function checkProfileWrites(run: () => void): boolean {
  const previous = onAccessFailure;
  let failed = false;
  let readable = true;
  let completed = false;
  onAccessFailure = (read) => {
    failed = true;
    if (read) readable = false;
    previous?.(read);
  };
  try {
    run();
    completed = true;
  } catch (error) {
    if (!failed) throw error;
  } finally {
    onAccessFailure = previous;
  }
  // Try both stores even if one is still unavailable.
  return retries.map(retry => retry()).every(Boolean) && readable && completed;
}

function scoped(store: () => Storage): () => StorageEntries {
  const live = () => !slot || localStore().getItem(slotMarker(slot)) === '1';
  const open = () => {
    if (!live()) throw new Error('Profile space is unavailable');
    return store();
  };
  // Keep only refused values, one per entry. Successful checkpoints leave no retained copy.
  const pending = new Map<string, { value: string | null; before: string | null | undefined }>();
  const apply = (target: Storage, key: string, value: string | null) => {
    if (value === null) target.removeItem(key);
    else target.setItem(key, value);
    // Removal in another tab can race with the write of a slot entry.
    if (value !== null && slot && key.startsWith(namespace) && !live()) target.removeItem(key);
  };
  const write = (key: string, value: string | null) => {
    let target: Storage | undefined;
    try {
      target = open();
      apply(target, key, value);
      const actual = target.getItem(key);
      if (actual === value) pending.delete(key);
      else pending.set(key, { value, before: actual });
    } catch (error) {
      let before: string | null | undefined;
      try { before = target?.getItem(key); } catch { /* storage itself is inaccessible */ }
      pending.set(key, { value, before });
      onAccessFailure?.(false);
      throw error;
    }
  };
  retries.push(() => {
    for (const [key, { value, before }] of pending) {
      try {
        const target = open();
        const actual = target.getItem(key);
        if (actual !== value) {
          // A newer write from another tab can carry changes absent from this checkpoint.
          if (before !== undefined && actual !== before) continue;
          apply(target, key, value);
        }
        if (target.getItem(key) === value) pending.delete(key);
      } catch { /* leave it pending and let the switch report the refusal */ }
    }
    return !pending.size;
  });
  const entries: StorageEntries = {
    getItem(key) {
      try { return open().getItem(key); } catch (error) {
        onAccessFailure?.(true);
        throw error;
      }
    },
    removeItem: key => write(key, null),
    setItem: write,
  };
  return () => debugSpaces || onAccessFailure ? entries : store();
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
    // App entitlement records are device metadata, even when their storefront is disabled.
    const appEntitlement = /^stp-games\.[a-z0-9-]+\.play-entitlement\.v[1-9]\d*$/;
    return [...Object.keys(localStore()), ...Object.keys(tabStore())].some(key =>
      key.startsWith(slotPrefix) ? !!slot && key.startsWith(namespace) :
        /^stp-games\b(?!\.reloaded$)/.test(key) && key !== deviceKey('language') &&
        !appEntitlement.test(key) && key !== slotSelection);
  } catch {
    return false;
  }
}
