# Deploy the games

This repository owns the site content, publisher and static server files under
[`deploy/site`](../deploy/site). The platform team supplies the namespaces,
quota, access, DNS addresses, certificates and scoped storage keys. It also
installs the server for the first time. The server files and tests share the
[publisher's upstream source and MIT licence](../scripts/deploy/publisher/README.md).

## First installation

1. Render `kubectl kustomize deploy/site/overlays/preproduction` and the
   equivalent `production` overlay. The platform compares the production
   render with the running Games resources before changing anything. The
   owner must approve the production server update before any publication.
2. In `sentropic-apps-spa-preprod` and `sentropic-apps-spa-prod`, the platform
   supplies a ConfigMap named `spa-release-trust` containing `trust.json` from
   the existing Games trust policy. It includes trusted authorities and logs,
   the Release workflow identity on `refs/heads/main`, GitHub issuer and
   repository claims, the Games archive pattern, `notBefore`,
   `patienceSeconds` and `everySeconds`. Leave `asked` unset for ordinary
   operation. The overlay supplies the bucket prefix. Restart the checker
   pods after changing the trust policy. The TLS Secret is referenced by name.
3. The platform applies preproduction, checks the ingress certificate and DNS
   for `games-preprod.sent-tech.ca`, and seeds a verified release for the
   readiness check. Check `/` and `/.release.json` over HTTPS, verify the
   digest and former version, and check a missing asset returns 404.
4. The conductor disabled **Deploy** on 28 December. Once preproduction
   answers, enable it with `gh workflow enable deploy.yml`.

## Publication and checks

Configure GitHub environments `games-preprod` and `games-production` with
`SPA_SITE_URL`, `SPA_SITE_FOLDER`, `SPA_S3_ENDPOINT`, `SPA_S3_REGION`,
`SPA_S3_BUCKET` and scoped secrets `SPA_S3_ACCESS_KEY_ID` and
`SPA_S3_SECRET_ACCESS_KEY`. Each environment needs exactly one deployment
branch policy, of type Branch for `main`. Set the owner as a required reviewer
for production. The URL and folder must match the exact site registry entry.

Set `SPA_PRODUCTION_PUBLIC_BUCKET_URL` to the HTTPS bucket-host origin for
anonymous preflight. The release checker fetches `release.txt`, the archive,
manifest and bundle anonymously from its own prefix, and nginx serves its
verified local files. Both sites therefore require `writeAccess: public-read`
in [the registry](../scripts/deploy/publisher/sites.json). An authenticated
reader can use `writeAccess: none`, which omits `x-amz-acl`. The server here
needs readable objects before it can become ready. Receipts and locks are
written without a public ACL.

A successful **Release** starts **Deploy**. To deploy an existing release,
dispatch **Deploy** from `main` with the version without `v`. The jobs verify
the signed archive and manifest, check the production home page and pointer,
run the saved-data and browser checks, publish to preproduction and check its
public bytes. A return or repeat of the served version uses the checked
archive for its browser smoke test. Production requires owner approval and
rechecks the baseline before its first write. Publication uses the in-repo
publisher and pinned cosign. The GitHub read token is sent only on original
API requests.

Production currently returns 404 for `/.release.json`. Matching the home
page to a signed manifest can identify the live version. Server acceptance,
former version and server-side return timing remain unconfirmed. An
anonymous bucket read returning 403 leaves that check unknown until an
authenticated read. The readiness gate and owner approval still apply.

## Return

Dispatch **Deploy** with the previous version within the 24-hour return
window. `release.txt` selects the former digest. The verified home page can
block deployment if it disagrees with the pointer. After the window, revert
through a pull request and publish a new version. If a publication was cut
after the pointer switched, check the public status and receipt. With a
missing receipt the server decides using its own return window. Repeat a
pending publication or use a version signed after both pointer entries.
The publisher checks the pointer and advisory lock through the switch and
verifies public file hashes before recording success.

Record changes to protected saved-data files in
[`agreements.json`](../scripts/deploy/agreements.json). Put applicable
browser trials in [`trials.json`](../scripts/deploy/trials.json), using an empty
list when there are no extra trials. Review queued runs before an urgent
return. An individual running deployment is allowed to finish.
