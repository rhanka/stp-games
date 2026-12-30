# Static server release

Adapted from `.github/workflows/deploy.yml` and `deploy/ci/apps-release/`
in [rhanka/sentropic-apps at c81f2997](https://github.com/rhanka/sentropic-apps/tree/c81f2997ac37c5a8de7cb235a42a9b220cc06fe7), MIT.
The copy runs solely from this repository. See [the licence](LICENSE).

- Approval keeps the upstream main-branch, owner and run checks.
- Kube, quota and release keep the namespace checks, server dry run,
  resource version checks, pod observation and automatic return. They use
  surge rollout, a namespace lock, and static site checks. The serving
  Service, Ingress and NetworkPolicy stay under platform control after creation.
- Render takes versioned overlays from local Git. The workflow carries one
  signed content plan and checks that both server renders differ only in the
  site address and storage prefix.
- Image proof checks pinned public registry manifests and compares the
  reported running digests. There is no backend build or image handoff.
- RBAC comes from the calls this runner makes. The self-tests simulate
  admission, conflicts, pod readiness, image proof and recovery.
- Host, move, interruption hooks, Pages, backup, migration and split backend
  paths were dropped. The site and tier settings are in [site.json](site.json).
