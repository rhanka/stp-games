import { signal } from '@preact/signals';

/** Not in the DOM types: only Chromium browsers send it. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

const offer = signal<InstallPromptEvent | null>(null);

/** The browser offers to install the application, and the player has not answered yet. */
export const canInstall = () => offer.value !== null;

/** Keeps the offer of the browser for the button, instead of letting the browser show its own banner. */
export function followInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer.value = event as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    offer.value = null;
  });
}

/** Opens the dialog of the browser. An offer serves once, so the button goes away whatever the answer. */
export async function install() {
  const event = offer.peek();
  offer.value = null;
  await event?.prompt();
}

/** On iOS and iPadOS, installing goes through the Share menu. `standalone` exists only there, and is true once installed. */
export const needsManualInstall = () => (navigator as { standalone?: boolean }).standalone === false;
