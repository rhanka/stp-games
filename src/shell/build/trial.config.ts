// `npm run rooms`: a development server for the trial of the rooms, alone on its port. It adds the script of the rules to the usual configuration, puts
// the accounts of the trial in place of none (src/duo/open.ts), and opens the page of the referee. Neither `npm run build` nor the preview of the site uses this file.
import { mergeConfig, type Plugin } from 'vite';
import site from '../../../vite.config.ts';
import { buildRules, type RulesScript } from './rules.ts';

function trial(): Plugin {
  let script: Promise<RulesScript> | undefined;
  return {
    name: 'stp-games:trial',
    apply: 'serve',
    enforce: 'pre',
    resolveId(source, importer) {
      return source.endsWith('/duo/open') && importer ? this.resolve('/src/duo/trial/open.ts', importer) : null;
    },
    configureServer(server) {
      const made = () => (script ??= buildRules(server.config.root));
      server.watcher.on('change', () => { script = undefined; });
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (!(url.pathname === '/' && !url.searchParams.has('me')) && !url.pathname.startsWith('/rules/')) return next();
        made().then(({ source, sha256 }) => {
          if (url.pathname === '/') {
            response.writeHead(302, { location: `/src/duo/trial/trial.html${url.search}` }).end();
          } else if (url.pathname === `/rules/${sha256}.js`) {
            response.writeHead(200, { 'content-type': 'text/javascript' }).end(source);
          } else {
            response.writeHead(404).end();
          }
        }, next);
      });
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(_, { server }) {
        if (!server) return [];
        const { sha256 } = await (script ??= buildRules(server.config.root));
        return [{ tag: 'meta', attrs: { name: 'rules', content: sha256 }, injectTo: 'head' }];
      },
    },
  };
}

export default mergeConfig(site, { cacheDir: 'e2e-output/vite-rooms', plugins: [trial()], server: { host: '127.0.0.1', port: 4174, strictPort: true } });
