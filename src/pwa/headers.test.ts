import { expect, it } from 'vitest';
import server from '../../deploy/site/nginx/spa.conf?raw';
import guide from '../../docs/RELEASE.md?raw';
import page from '../../index.html?raw';
import { securityHeaders } from './headers';

it('advises in the guide the headers that the browser check uses', () => {
  for (const [name, value] of Object.entries(securityHeaders)) expect(guide).toContain(`\n${name}: ${value}\n`);
});

it('gives each permission of the preview the same value on the production server, payment for this site alone', () => {
  const directives = (policy = '') => Object.fromEntries(policy.split(', ').map((directive) => directive.split('=')));
  const policies = [...server.matchAll(/add_header Permissions-Policy "([^"]*)" always;/g)];
  expect(policies).toHaveLength(1);
  const preview = directives(securityHeaders['Permissions-Policy']);
  expect(preview.payment).toBe('(self)');
  expect(directives(policies[0][1])).toMatchObject(preview);
});

it('has a page without inline script or style, which the policy would block', () => {
  expect(page).not.toMatch(/<style|\s(style|on\w+)=|<script(?![^>]*\ssrc=)/i);
});
