import { language } from './i18n';
import { checkProfileWrites, localStore, slot, slotMarker, slotPattern, slotPrefix, slotSelection, tabStore } from './storage';

const live = (id: string) => localStore().getItem(slotMarker(id)) === '1';

function clearEntries(store: Storage, id: string) {
  const prefix = slotMarker(id) + '.';
  for (const key of Object.keys(store)) if (key.startsWith(prefix)) store.removeItem(key);
}

function clearTab(id: string) {
  try { clearEntries(tabStore(), id); } catch { /* the browser refused storage */ }
}

/** The empty string is the original space. Other IDs are neither names nor credentials. */
export function profileSpaces(close: () => void, reload: () => void, {
  prepare = () => {},
  saveFailed = () => {},
  selectionFailed = () => {},
  reopen = () => {},
} = {}) {
  const leave = (id: string) => {
    // If another tab already removed this space, its last writes can no longer be kept.
    const removed = slot && !live(slot);
    const save = (step: () => void) => {
      if (removed) step();
      else if (!checkProfileWrites(step)) {
        saveFailed();
        throw new Error('Profile data could not be kept');
      }
    };
    save(prepare);
    try {
      save(close);
      try {
        const tab = tabStore();
        if (id) tab.setItem(slotSelection, id);
        else tab.removeItem(slotSelection);
        if ((tab.getItem(slotSelection) ?? '') !== id) throw new Error('Profile selection could not be kept');
      } catch (error) {
        selectionFailed();
        throw error;
      }
    } catch (error) {
      reopen();
      throw error;
    }
  };
  const switchTo = (id: string) => {
    if (id && (!slotPattern.test(id) || !live(id))) throw new Error('Unknown profile space');
    if (id !== slot) {
      leave(id);
      reload();
    }
  };
  return {
    current: slot,
    list() {
      const others = Object.keys(localStore()).filter(key => key.startsWith(slotPrefix))
        .map(key => key.slice(slotPrefix.length)).filter(id => slotPattern.test(id) && live(id));
      return ['', ...others];
    },
    create() {
      const id = crypto.randomUUID().replaceAll('-', '');
      localStore().setItem(slotMarker(id), '1');
      if (!live(id)) throw new Error('Profile space could not be kept');
      return id;
    },
    switch: switchTo,
    remove(id: string) {
      if (!slotPattern.test(id)) throw new Error('Only an added profile space can be removed');
      if (id === slot) leave('');
      const store = localStore();
      store.removeItem(slotMarker(id));
      clearEntries(store, id);
      clearTab(id);
      if (id === slot) reload();
    },
  };
}

export function openProfileDebug(close: () => void, reopen?: () => void) {
  const api = profileSpaces(close, () => location.reload(), {
    // Give the mounted game the same chance to save as on navigation.
    prepare: () => window.dispatchEvent(new Event('pagehide')),
    saveFailed: () => window.alert(language === 'fr'
      ? 'Les données n’ont pas pu être enregistrées. Vous restez dans cet espace.'
      : 'Your data could not be saved. You are staying in this space.'),
    selectionFailed: () => window.alert(language === 'fr'
      ? 'Le choix de l’espace n’a pas pu être enregistré. Vous restez dans cet espace.'
      : 'The selected space could not be saved. You are staying in this space.'),
    reopen,
  });
  Object.assign(window, { profileSpaces: api });

  // Each tab can clear only its own catalogue position.
  window.addEventListener('storage', ({ key, newValue }) => {
    if (key === null) {
      if (slot && !live(slot)) {
        clearTab(slot);
        api.switch('');
      }
      return;
    }
    const id = key.slice(slotPrefix.length);
    if (!key.startsWith(slotPrefix) || !slotPattern.test(id) || newValue !== null) return;
    clearTab(id);
    if (id === slot) api.switch('');
  });
  if (slot && !live(slot)) {
    clearTab(slot);
    api.switch('');
  }
}
