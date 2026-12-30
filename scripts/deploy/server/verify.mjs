import { createHash } from 'node:crypto';
import site from './site.json' with { type: 'json' };

export const digestPattern = /^sha256:(?!0{64}$)[a-f0-9]{64}$/;
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export class ReleaseError extends Error {}
export function requireRelease(condition, message) {
  if (!condition) throw new ReleaseError(message);
}

export async function proveImages(images, request = fetch) {
  const proofs = {};
  const get = (url, options = {}) => request(url, {
    redirect: 'error', signal: AbortSignal.timeout(15000), ...options,
  });
  for (const [name, ref] of Object.entries(images)) {
    const repo = site.images[name];
    const [registry, digest] = ref.split('@');
    requireRelease(repo && registry === 'ghcr.io/' + repo && digestPattern.test(digest), 'Image is outside the release registry.');
    const token = await get('https://ghcr.io/token?' + new URLSearchParams({ service: 'ghcr.io', scope: 'repository:' + repo + ':pull' }));
    requireRelease(token.ok, 'Cannot read the public image registry.');
    const { token: bearer } = await token.json();
    requireRelease(typeof bearer === 'string' && bearer, 'The public registry gave no read token.');
    const manifest = async expected => {
      requireRelease(digestPattern.test(expected), 'Invalid image descriptor.');
      const response = await get('https://ghcr.io/v2/' + repo + '/manifests/' + expected, { headers: {
        Authorization: 'Bearer ' + bearer,
        Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json',
      } });
      requireRelease(response.ok, 'Pinned image was not found.');
      const bytes = Buffer.from(await response.arrayBuffer());
      requireRelease('sha256:' + hash(bytes) === expected, 'Image manifest digest differs from its pin.');
      return JSON.parse(bytes);
    };
    const root = await manifest(digest);
    const entries = root.manifests?.filter(m => m.platform?.os === 'linux' && ['amd64', 'arm64'].includes(m.platform.architecture));
    const configs = entries ? await Promise.all(entries.map(async entry => {
      const child = await manifest(entry.digest);
      return [entry.digest, child.config?.digest];
    })) : [[digest, root.config?.digest]];
    requireRelease(configs.length && configs.flat().every(value => digestPattern.test(value)), 'No supported image was proven.');
    proofs[ref] = [...new Set(configs.flat())];
    // A runtime can report the index, child manifest or image config digest.
    proofs[ref].push(digest);
  }
  return proofs;
}
