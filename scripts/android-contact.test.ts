import { expect, it } from 'vitest';
import { contactOf } from './android-contact.mjs';

it('reads the contact address written in src/pwa/privacy.ts', () => {
  expect(contactOf("export const CONTACT_EMAIL = 'privacy@sent-tech.ca';\n")).toBe('privacy@sent-tech.ca');
  expect(contactOf("export const CONTACT_EMAIL='privacy@sent-tech.ca';")).toBe('privacy@sent-tech.ca');
});

it('finds no contact while the address is empty, blank or absent', () => {
  expect(contactOf("export const CONTACT_EMAIL = '';")).toBeNull();
  expect(contactOf("export const CONTACT_EMAIL = '   ';")).toBeNull();
  expect(contactOf('export const OTHER = 1;')).toBeNull();
  expect(contactOf('')).toBeNull();
});
