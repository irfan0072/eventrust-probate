/** Builds the site and API for local testing, then starts the Firebase emulators. Nothing here can reach a live project. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
const run = (c, a) => execFileSync(c, a, { stdio: 'inherit' });
run('node', ['functions/build.mjs']); run('npx', ['vite', 'build', '--mode', 'emulator', '--outDir', 'dist-emulator', '--logLevel', 'warn']);
const c = JSON.parse(readFileSync('firebase.json', 'utf8')); c.hosting.public = 'dist-emulator'; writeFileSync('firebase.emulator.json', JSON.stringify(c, null, 2));
// The standalone CLI bundles Node 18, so its script is run with this Node instead when present.
const cached = `${homedir()}/.cache/firebase/tools/lib/node_modules/firebase-tools/lib/bin/firebase.js`, args = ['emulators:start', '--config', 'firebase.emulator.json', '--project', 'demo-evertrust', '--only', 'auth,functions,firestore,storage,hosting'];
const p = existsSync(cached) ? spawn('node', [cached, ...args], { stdio: 'inherit' }) : spawn('firebase', args, { stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill('SIGINT')); p.on('exit', (x) => process.exit(x ?? 0));
