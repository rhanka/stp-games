import { join } from 'node:path';
import { runnerImport } from 'vite';
import { buildRules } from './rules.ts';

const { source } = await buildRules(join(import.meta.dirname, '../../..'));
const { module } = await runnerImport<typeof import('./drill')>(join(import.meta.dirname, 'drill.ts'), { envDir: false });
await module.drill(source, console.log);
