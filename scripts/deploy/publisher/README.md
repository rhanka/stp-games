# Games publisher

The publisher, release checker, site registry and Games tests come from
`rhanka/sentropic-apps`, commit `48b9c9ec3fc697287e97d25d16aea940cfce3345`,
under `apps/spa`. See [MIT licence](LICENSE).

`sites.json` lists the Games destinations. `writeAccess` is `public-read`
or `none`. The latter omits the ACL header and requires
`readAccess: authenticated`. Both current servers fetch anonymously and
require `public-read`. The publisher, release checker and nginx share
`release-check/mime.types`. Both archive readers use the same file and
manifest validation. See [deployment instructions](../../../docs/DEPLOY.md).

One Games-specific exception diverges from upstream: `validateEntryPath` in
`release-check/archive.mjs` lets the exact regular file
`.well-known/assetlinks.json` through the hidden-segment check (the Digital
Asset Links file of the Android apps, built from `android/games.json`); its
folder, its neighbours and the same name elsewhere or in another case stay
refused, and `deploy/site/nginx/spa.conf` serves it with an exact location
from the current release only.
