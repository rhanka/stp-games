import type { Translated } from '../core/i18n';

/** The address that the privacy pages give as a contact. Empty: the pages are published, but no page of the site links them yet. */
export const CONTACT_EMAIL = 'contact@sent-tech.ca';

export const privacyPages = {
  fr: { file: 'confidentialite.html', label: 'Confidentialité', contact: 'Courriel' },
  en: { file: 'privacy.html', label: 'Privacy policy', contact: 'Email' },
} satisfies Translated<{ file: string; label: string; contact: string }>;

/** The styles of these pages: which links show in an app of one game (`privacyBuild.ts`). */
export const PRIVACY_STYLES = 'privacy.css';
