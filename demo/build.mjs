// Builds public/build: the app from app/frontend, the workflow and database files as text, and Postgres for the browser.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'public/build');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = Object.fromEntries(['database', 'workflow'].flatMap((dir) =>
  readdirSync(resolve(root, dir)).filter((name) => /\.(sql|js)$/.test(name)).map((name) => [`${dir}/${name}`, readFileSync(resolve(root, dir, name), 'utf8')])));

const replace = { name: 'retool-parts', setup(b) {
  // Retool provides these two folders inside its editor. Here they are small stand-ins.
  b.onResolve({ filter: /^\.\/hooks\/backend$/ }, () => ({ path: resolve(root, 'demo/shim/hooks.ts') }));
  b.onResolve({ filter: /^\.\/lib\/shadcn\// }, () => ({ path: resolve(root, 'demo/shim/ui.tsx') }));
  b.onResolve({ filter: /^repo-files$/ }, () => ({ path: 'repo-files', namespace: 'files' }));
  b.onLoad({ filter: /.*/, namespace: 'files' }, () => ({ contents: JSON.stringify(files), loader: 'json' }));
} };
await build({
  entryPoints: [resolve(root, 'demo/main.tsx')], outfile: resolve(out, 'app.js'), bundle: true, format: 'esm', minify: true,
  jsx: 'automatic', external: ['./pglite/index.js'], define: { 'process.env.NODE_ENV': '"production"' }, plugins: [replace],
});
execFileSync(resolve(root, 'node_modules/.bin/tailwindcss'), ['-i', 'demo/app.css', '-o', 'public/build/app.css', '--minify'], { cwd: root, stdio: 'inherit' });

const dist = resolve(root, 'node_modules/@electric-sql/pglite/dist');
mkdirSync(resolve(out, 'pglite'));
for (const name of readdirSync(dist)) if (/^(index|chunk-.*)\.js$|^(pglite|initdb)\.wasm$/.test(name)) copyFileSync(resolve(dist, name), resolve(out, 'pglite', name));
writeFileSync(resolve(out, 'pglite/pglite.data.gz'), gzipSync(readFileSync(resolve(dist, 'pglite.data')), { level: 9 }));
