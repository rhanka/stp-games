import { expect, it } from 'vitest';
import guide from '../../docs/RELEASE.md?raw';
import page from '../../index.html?raw';
import { securityHeaders } from './headers';

it('advises in the guide the headers that the browser check uses', () => {
  for (const [name, value] of Object.entries(securityHeaders)) expect(guide).toContain(`\n${name}: ${value}\n`);
});

it('has a page without inline script or style, which the policy would block', () => {
  expect(page).not.toMatch(/<style|\s(style|on\w+)=|<script(?![^>]*\ssrc=)/i);
});
