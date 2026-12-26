import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
await build({ entryPoints: [`${root}functions/src/index.ts`], outfile: `${root}functions/lib/index.js`, bundle: true, platform: 'node', target: 'node20', format: 'esm', alias: { '@': `${root}src` }, external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'], logLevel: 'warning', legalComments: 'none' });
