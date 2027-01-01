// The privacy link of the parental settings: only in an app of one game, and only once the policy
// pages can give a contact. The ordinary site links the pages nowhere, with or without a contact.
import { afterEach, expect, it, vi } from 'vitest';
import { all, installPage, page } from '../testPage';

installPage();

afterEach(() => {
  vi.doUnmock('../../pwa/privacy');
  vi.resetModules();
});

/** The settings page with the contact the test asks for: fresh modules, so that the mock takes. */
async function settings(contact: string) {
  vi.resetModules();
  vi.doMock('../../pwa/privacy', async (original) => {
    const real = await original<typeof import('../../pwa/privacy')>();
    return { ...real, CONTACT_EMAIL: contact };
  });
  const { h, render } = await import('preact');
  const { act } = await import('preact/test-utils');
  const { ParentsPage } = await import('./ParentsPage');
  const { solo } = await import('../solo');
  const { language } = await import('../../core/i18n');
  const { privacyPages } = await import('../../pwa/privacy');
  const href = `./${privacyPages[language].file}`;
  const root = page.root as unknown as Element;
  const show = (alone: string | null) => act(() => {
    render(null, root);
    solo.value = alone;
    render(h(ParentsPage, { games: [] }), root);
  });
  /** Whether the page links the policy: in an app, with the mark that keeps this app in the links of the policy. */
  const linked = (app = '') => all('a').some((a) => a.getAttribute('href') === `${href}${app && `#app-${app}`}`);
  return { show, linked };
}

it('links the privacy policy in the settings of an app of one game, and nowhere on the ordinary site', async () => {
  const { show, linked } = await settings('privacy@sent-tech.ca');
  await show(null); // the ordinary site, contact set
  expect(linked()).toBe(false);
  await show('flipper'); // an app of one game
  expect(linked('flipper')).toBe(true);
});

it('links nothing while the policy pages can give no contact', async () => {
  const { show, linked } = await settings('');
  await show('flipper');
  expect(linked('flipper')).toBe(false);
  expect(linked()).toBe(false);
  await show(null);
  expect(linked()).toBe(false);
});

it('links the offline licences page on the ordinary site and with ?app=<id> in a solo app', async () => {
  const { show } = await settings('');
  const { language } = await import('../../core/i18n');
  const { licencePages } = await import('../../pwa/licences');
  const baseHref = `./${licencePages[language].file}`;
  await show(null);
  expect(all('a').some((a) => a.getAttribute('href') === baseHref)).toBe(true);
  await show('flipper');
  expect(all('a').some((a) => a.getAttribute('href') === `${baseHref}?app=flipper`)).toBe(true);
});
