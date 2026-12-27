import { language } from './i18n';
import { localStore, slot, slotMarker, slotPattern, slotPrefix, slotSelection, tabStore } from './storage';
import { startDeviceCount } from '../shell/learning/store';
import { saved } from '../shell/saved';

const live = (id: string) => localStore().getItem(slotMarker(id)) === '1';

function clearEntries(store: Storage, id: string) {
  const prefix = slotMarker(id) + '.';
  for (const key of Object.keys(store)) if (key.startsWith(prefix)) store.removeItem(key);
}

function clearTab(id: string) {
  try { clearEntries(tabStore(), id); } catch { /* the browser refused storage */ }
}

/** The empty string is the original space. Other IDs are neither names nor credentials. */
export function profileSpaces(close: () => void, reload: () => void, prepare = () => {}, selectionFailed = () => {}) {
  const leave = (id: string) => {
    prepare();
    try {
      const tab = tabStore();
      if (id) tab.setItem(slotSelection, id);
      else tab.removeItem(slotSelection);
      if ((tab.getItem(slotSelection) ?? '') !== id) throw new Error('Profile selection could not be kept');
    } catch (error) {
      selectionFailed();
      throw error;
    }
    close();
  };
  const switchTo = (id: string) => {
    if (id && (!slotPattern.test(id) || !live(id))) throw new Error('Unknown profile space');
    if (id !== slot) {
      if (id) startDeviceCount();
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
      startDeviceCount();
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

export function openProfileDebug(close: () => void) {
  const api = profileSpaces(close, () => location.reload(), () => {
    if (slot && !live(slot)) return; // The other tab already removed the space.
    // Give the mounted game the same chance to save as on navigation.
    window.dispatchEvent(new Event('pagehide'));
    if (saved.hasUnkept()) {
      const message = language === 'fr'
        ? 'La partie n’a pas pu être enregistrée. Vous restez dans cet espace.'
        : 'The round could not be saved. You are staying in this space.';
      window.alert(message);
      throw new Error(message);
    }
  }, () => window.alert(language === 'fr'
    ? 'Le choix de l’espace n’a pas pu être enregistré. Vous restez dans cet espace.'
    : 'The selected space could not be saved. You are staying in this space.'));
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
