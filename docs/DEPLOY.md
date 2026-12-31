# Deploy the games

This repository delivers the static server and signed content. The platform
supplies namespaces, DNS, TLS, quota, trust and scoped credentials.

## Platform setup

1. First production run: an explicit takeover, never automatic. The render
   at `771b4f80` is **not** what runs — do not confirm the live server
   against it. Instead, the platform team records the exact live objects in
   [legacy-production.json](../scripts/deploy/server/legacy-production.json)
   (`"filled": true`, `objects` holding the Deployment `spa`, its Service,
   Ingress and NetworkPolicy, and the ConfigMap(s) its `nginx-conf` and
   `release-check` volumes mount — the relay model has one container and
   the nginx ConfigMap only, and that recorded state is accepted):
   `kubectl get deployment/spa service/spa ingress/spa networkpolicy/spa configmap/<nginx-conf-name> configmap/<release-check-name> -n sentropic-apps-spa-prod -o json | node scripts/deploy/server/record-legacy.mjs > scripts/deploy/server/legacy-production.json`
   (omit the `release-check` ConfigMap when the Deployment does not mount
   it). The recorder cleans the raw output — status, managed fields,
   resource versions, allocated Service fields and Kubernetes defaults
   are removed — and refuses anything it does not recognise.
   Keep the baseline commit in main's history. On the first production run,
   CI compares every live object and the running pod exactly with that file
   and refuses anything unknown. Under the namespace lock, before changing
   anything, it saves the live objects in the `spa-legacy-snapshot`
   ConfigMap — the saved state for the return path — then updates the
   Deployment. The takeover runs only inside the `games-production`
   environment, after the owner's approval. Until the file is filled,
   production publishes content without touching the server, as the current
   tool on main does, and the run log says so.
2. Provide the namespaces `sentropic-apps-spa-preprod` and
   `sentropic-apps-spa-prod`. Give each room for two pods during rollout
   (400m CPU and 1 GiB memory in limits, plus any other workloads). The
   checker uses a 640 MiB disk-backed volume for the current, former and
   incoming release. Allow disk and object quota for the surge, extra
   ReplicaSet and versioned ConfigMaps. Keep previous ConfigMaps for returns.
3. Install the existing Games trust policy in each `spa-release-trust`
   ConfigMap. Mount it as `trust.json`, with the Release workflow identity on
   `main`, GitHub claims, archive pattern, trusted authorities and logs,
   `notBefore`, `patienceSeconds` and `everySeconds`. Leave `asked` unset.
   Supply DNS and certificates for both Ingress hosts. Check the policy's
   DNS and OVH addresses before rollout.
4. Apply the steady [preproduction RBAC](../deploy/site/preproduction-rbac.json)
   and [production RBAC](../deploy/site/production-rbac.json) in their own
   namespaces. Give each `games-deploy` account only its generated
   RoleBinding and the standard Kubernetes self-review/discovery rights.
   Audit other RoleBindings and all ClusterRoleBindings: CI reviews its own
   namespace, cluster scope and the other known namespaces, and refuses any
   extra right. Compare the files with
   `node scripts/deploy/server/rbac.mjs preproduction` or `production`.

   In plain terms, the steady rights are: get and update only the Deployment
   named `spa`; get and create ConfigMaps (each release needs new versioned
   maps, and Kubernetes cannot restrict a create grant to an object name);
   update only the lock ConfigMap; get the Service, Ingress and
   NetworkPolicy named `spa`; list pods, ReplicaSets and resource quotas.
   "Update the deployment" lets the account replace the whole `spa` spec —
   images, volumes, probes, service account fields, everything. RBAC cannot
   narrow that further, so the platform must set an admission rule (a
   ValidatingAdmissionPolicy or an admission webhook) that rejects a `spa`
   Deployment change by `games-deploy` unless it keeps: the name `spa` in
   this namespace, exactly the two pinned container images, no
   `serviceAccountName` other than the default, no `imagePullSecrets`, no
   secret volumes and no secret environment values, and only the declared
   volume mounts. CI dry-runs and re-checks the live object, but admission
   is the platform's guarantee between CI runs. No bootstrap Role is
   asked for: preproduction already exists and runs its server, so the
   steady RBAC above is all the platform applies. (The bootstrap Role
   survives only in the appendix, for a namespace that is empty.)
5. Configure the two GitHub environments as below. Once the platform has
   compared production and configured preproduction, enable the Deploy
   workflow and dispatch the current signed version from `main`.

## GitHub environments

Use `games-preprod` and `games-production`. Limit deployments to a single
branch policy for `main`. Require the GitHub user `rhanka` as the sole production reviewer and disable
administrator bypass. Keep that reviewer after the repository moves to the
`stp-platform` organisation.

- Vars `GAMES_KUBE_SERVER`, `SPA_SITE_URL`, `SPA_SITE_FOLDER`,
  `SPA_S3_ENDPOINT`, `SPA_S3_REGION` and `SPA_S3_BUCKET`. Match the targets
  in [site.json](../scripts/deploy/server/site.json).
- Secrets `GAMES_KUBE_CONFIG_DATA` (base64 kubeconfig with an inline
  account token, HTTPS and the tier namespace), `SPA_S3_ACCESS_KEY_ID`
  and `SPA_S3_SECRET_ACCESS_KEY`. Scope storage access to the tier prefix.
- Repository var `SPA_PRODUCTION_PUBLIC_BUCKET_URL` points to the public
  bucket origin. The checker reads the pointer and signed objects over
  anonymous HTTPS. Both [site entries](../scripts/deploy/publisher/sites.json)
  use `public-read`. Receipts and publication locks stay private.

## Repository transfer

GitHub reads, downloads and run links use the current repository address.
The publisher recognises signatures from the Release workflow on `main`
at either address. Keep both signer rules on the servers so a release signed
before the transfer can still be served and returned to within the usual
24-hour window.

Read the current `trust.json` in `spa-release-trust` in **each** namespace
before preparing the policy. Record its complete `workflows` and `claims`.
Use the old Release identity and copy its claim keys and values verbatim
into the first rule. For the new rule, copy the same keys. Confirm each exact
value against the expected GitHub certificate for the transferred repository.
The repository ID stays the same. Check any claim that includes the repository
name, owner name, owner ID, workflow URL or a ref with an embedded repository
address. Keep the other settings from that namespace, including `authorities`,
`logs`, `archive`, `notBefore`, `patienceSeconds` and `everySeconds`.

Replace the top-level `workflows` and `claims` with this `rules` block.
The two empty objects below are placeholders for the complete claim maps
read and checked above.

```json
{
  "rules": [
    {
      "workflow": "https://github.com/rhanka/stp-games/.github/workflows/release.yml@refs/heads/main",
      "claims": {}
    },
    {
      "workflow": "https://github.com/stp-platform/stp-games/.github/workflows/release.yml@refs/heads/main",
      "claims": {}
    }
  ]
}
```

1. In preproduction, roll out the new checker with the current policy and
   confirm it serves the current release.
2. Update the preproduction policy and restart the checker so it reloads
   `trust.json`. Verify an existing release signed at the old address and,
   once available, one signed at the new address.
3. Repeat the checker rollout and then the policy update in production.
   Complete both rollouts before the first production deployment signed at
   the new address. For a content return, keep a server revision that supports
   the installed policy.

## Release and return

A successful Release starts Deploy. For a manual run, enter the published
version without `v`. The plan shows the signed content digest, the server
commits and a link to the production changes. Production starts after the
preproduction checks, browser trial and owner approval. A return to an
older version skips preproduction, as on main, and goes to production
after the owner's approval. The token passed
from preproduction to production is a hash of the plan fields, not a
signature — anyone with the plan can recompute it. Production rechecks the
live preproduction status inside the approved environment; that recheck,
not the token, is what binds the two runs. A same-version release needs
no token, but preproduction must be readable there, unless the run
repairs the servers alone (`server`); a server-only Deploy also runs
the preproduction job, so it repairs both tiers.

Without a cluster account for a tier, that tier runs the steps and
scripts of the tool on main word for word and no server script starts:
the log says the server is not touched, and a server-only release is
refused there. With a cluster account, CI checks account, namespace,
rights, state, image digests and quota. It
tries the server changes with server-side dry run. It rolls the server with
one surge pod, checks the running image and public status, then publishes
content. The server verifies files before switching the pointer it serves.
An unchanged server skips installation. On the first install, the pod
becomes ready after the first signed content arrives.

For a server-only return, select `server`, enter the version already online
in both tiers, and supply the earlier server commit. For a content-only
return, select `content` and enter the previous version within the 24-hour
return window. Select `both` with the earlier server commit and previous
content version to return both. The current pod serves while the older server
starts. Before publishing, CI refuses a candidate or former release that
does not fit the verifier that will run (archive bytes, unpacked bytes and
file count).
After the window, revert through a pull request and publish a new version.

A failed rollout returns the saved server. A content failure before the
pointer moves also returns a changed server. On a failed first publication,
CI retires the unverified server. If the pointer moved during an update,
CI keeps the server that can serve the new content. The checker keeps the last
verified files on disk until the next release passes. For a paired return,
CI can restore the newer server with either of the two checked releases
selected. If a rollout is interrupted after the wanted spec is already
live, a later run continues it instead of refusing, on every tier. A
server left broken by an interruption, when the live Deployment is still
one of our renders, is replaced by a newer revision under the namespace
lock; anything else is refused.

The `games-deploy-lock` ConfigMap records the lock `owner`, the GitHub run
id, its attempt and the time (`since`), and is cleared at the end of a
release. A lock whose run is finished on GitHub — or a previous attempt of
the current run — is taken over by a later run; a lock of a still-running
run is never taken over. If automatic server return fails, the lock stays
held. Inspect the Deployment, pointer and `/.release.json` before the
platform clears the `owner` by hand, and only once the recorded run is
finished. Keep publication runs serialized.

A manual `kubectl rollout restart` stamps a
`kubectl.kubernetes.io/restartedAt` annotation on the Deployment; a
release accepts it, ignores it, and notes it in the run log.

The archive limit is 32 MiB, with 50 MiB unpacked and 2,000 files. The pull
request build must fit within 80% of each limit. The verifier and nginx share
a 512 MiB pod limit. The checker heap is capped at 192 MiB, so external
buffers keep room inside its 416 MiB limit. Node 24.18 peaked at
341,696 KiB RSS while loading the current and former releases at all
three limits under that heap cap. Run
`node scripts/deploy/server/measure.mjs prepare <work>`, then run
`node --max-old-space-size=192 scripts/deploy/server/measure.mjs verify <work>`.

Record protected saved-data changes in
[agreements.json](../scripts/deploy/agreements.json) and extra browser trials
in [trials.json](../scripts/deploy/trials.json).

## Appendix: an empty preproduction namespace

Preproduction already exists today, so the platform is not asked for a
bootstrap Role. Only if the preproduction namespace were ever recreated
empty would the first installation need create rights, held in a
separate Role: apply
[preproduction bootstrap RBAC](../deploy/site/preproduction-bootstrap-rbac.json)
in `sentropic-apps-spa-preprod` before that first run, let the run
install the server, then remove it as soon as the install succeeds:
`kubectl delete rolebinding/games-deploy-bootstrap role/games-deploy-bootstrap -n sentropic-apps-spa-preprod`.
Production never needs a bootstrap Role: its Deployment already exists,
and the takeover in step 1 only updates it and creates ConfigMaps.
