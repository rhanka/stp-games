import { readFileSync } from 'node:fs';

export const releaseWorkflow = '.github/workflows/release.yml';
export const workflowIdentities = Object.freeze(JSON.parse(
  readFileSync(new URL('../sites.json', import.meta.url), 'utf8'),
).workflowIdentity);

/** The registry lists exact identities. Its first entry is the address for local use. */
const github = 'https://github.com/';
const mainWorkflow = `/${releaseWorkflow}@refs/heads/main`;
export const repositories = Object.freeze(workflowIdentities.map((identity) => {
  const name = identity.slice(github.length, -mainWorkflow.length);
  if (identity !== github + name + mainWorkflow || name.split('/').length !== 2)
    throw new Error('sites.json: expected exact GitHub Release identities on main');
  return name;
}));
export const defaultRepository = repositories[0];
/** GitHub keeps this number through a transfer. A repository made again at either address gets another one. */
export const repositoryId = '1507756052';

export function currentRepository(name = process.env.GITHUB_REPOSITORY ?? defaultRepository) {
  if (!repositories.includes(name)) throw new Error(`Untrusted GitHub repository: ${name}`);
  return name;
}

export function releaseProvenance(bundle, filename, digest, version, commit) {
  const payload = bundle?.dsseEnvelope?.payload;
  if (typeof payload !== 'string') return null;
  let statement;
  try { statement = JSON.parse(Buffer.from(payload, 'base64')); } catch { return null; }
  const { buildDefinition: build, runDetails: run } = statement?.predicate ?? {};
  const workflow = build?.externalParameters?.workflow;
  const ref = workflow?.ref;
  const origin = workflow?.repository;
  if (!repositories.some((name) => origin === github + name) ||
      !['refs/heads/main', `refs/tags/v${version}`].includes(ref)) return null;

  const identity = `${origin}/${releaseWorkflow}@${ref}`;
  const invocation = run?.metadata?.invocationId;
  const [, id, attempt] = typeof invocation === 'string'
    ? /\/actions\/runs\/([1-9]\d*)\/attempts\/([1-9]\d*)$/.exec(invocation) ?? [] : [];
  if (!id || invocation !== `${origin}/actions/runs/${id}/attempts/${attempt}` ||
      workflow.path !== releaseWorkflow || run.builder?.id !== identity ||
      build.buildType !== 'https://actions.github.io/buildtypes/workflow/v1' ||
      build.internalParameters?.github?.runner_environment !== 'github-hosted' ||
      build.internalParameters.github.repository_id !== repositoryId ||
      statement.predicateType !== 'https://slsa.dev/provenance/v1' ||
      !Array.isArray(build.resolvedDependencies) || !build.resolvedDependencies.some((dep) =>
        dep?.uri === `git+${origin}@${ref}` && /^[a-f0-9]{40}$/.test(dep.digest?.gitCommit ?? '') &&
        (commit === undefined || dep.digest.gitCommit === commit)) ||
      !Array.isArray(statement.subject) || !statement.subject.some((subject) =>
        subject?.name === filename && subject.digest?.sha256 === digest)) return null;
  return { identity, id, attempt };
}
