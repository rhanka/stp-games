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
