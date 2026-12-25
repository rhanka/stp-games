/**
 * Headers advised to the host in docs/RELEASE.md. `vite preview` sends them too, so the browser check plays every game
 * under them, and fails on any violation because the browser logs it as an error.
 */
export const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
};

/** For a site where two devices play: older Safari does not take a WebSocket of this address for `'self'`. Read in its notes, not verified on a device. */
export const headersWithRooms = (origin: string) => ({
  ...securityHeaders,
  'Content-Security-Policy': securityHeaders['Content-Security-Policy'].replace("connect-src 'self'", `connect-src 'self' ${origin.replace(/^http/, 'ws')}`),
});
