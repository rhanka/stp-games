import { expect, it } from 'vitest';
import guide from '../../docs/RELEASE.md?raw';
import page from '../../index.html?raw';
import { headersWithRooms, securityHeaders } from './headers';

it('advises in the guide the headers that the browser check uses', () => {
  for (const [name, value] of Object.entries(securityHeaders)) expect(guide).toContain(`\n${name}: ${value}\n`);
});

it('names the address of the rooms, and nothing else, where two devices play', () => {
  const { 'Content-Security-Policy': policy, ...others } = headersWithRooms('https://games.test');
  const { 'Content-Security-Policy': before, ...same } = securityHeaders;
  expect(policy.split('; ').filter((part) => !before.split('; ').includes(part))).toEqual(["connect-src 'self' wss://games.test"]);
  expect(policy.split('; ')).toHaveLength(before.split('; ').length);
  expect(others).toEqual(same);
});

it('has a page without inline script or style, which the policy would block', () => {
  expect(page).not.toMatch(/<style|\s(style|on\w+)=|<script(?![^>]*\ssrc=)/i);
});
