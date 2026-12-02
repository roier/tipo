import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 1. Emit TypeScript declaration files (.d.ts) for index + vite
execFileSync(
  path.join(root, 'node_modules/.bin/tsc'),
  ['--emitDeclarationOnly', '--declaration', '--outDir', distDir],
  { cwd: root, stdio: 'inherit' },
);

// Emit sibling .d.mts shims so ESM consumers and bin/tipo.mjs get strict types for .mjs imports
fs.writeFileSync(path.join(distDir, 'index.d.mts'), "export * from './index.js';\n", 'utf8');
fs.writeFileSync(
  path.join(distDir, 'vite.d.mts'),
  "export * from './vite.js';\nexport { default } from './vite.js';\n",
  'utf8',
);

// 2. Bundle browser + Node ESM entrypoint (zero Node builtins, pure JS WOFF1 + WOFF2)
const indexResult = await esbuild.build({
  entryPoints: [path.join(root, 'src/index.ts')],
  outfile: path.join(distDir, 'index.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  sourcemap: false,
  metafile: true,
  banner: {
    js: '/* Tipo — Zero-CLS Font Metric & Fallback CSS Generator (https://github.com/roier/tipo) | MIT License */',
  },
});

// 3. Verify browser compatibility on dist/index.mjs (no accidental Node builtin imports)
const bundleText = fs.readFileSync(path.join(distDir, 'index.mjs'), 'utf8');
const forbiddenNodePatterns = [
  /from\s+["']node:/,
  /require\s*\(\s*["'](?:fs|path|zlib|crypto|os|stream|buffer|node:)/,
];
for (const pattern of forbiddenNodePatterns) {
  if (pattern.test(bundleText)) {
    throw new Error(`Browser compatibility check failed: matched ${pattern} in dist/index.mjs`);
  }
}

// 4. Bundle Node-only Vite plugin subpath export (dist/vite.mjs), sharing dist/index.mjs
const externalIndexPlugin = {
  name: 'external-tipo-index',
  setup(build) {
    build.onResolve({ filter: /^\.\/index\.js$/ }, () => ({
      path: './index.mjs',
      external: true,
    }));
  },
};

const viteResult = await esbuild.build({
  entryPoints: [path.join(root, 'src/vite.ts')],
  outfile: path.join(distDir, 'vite.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node18'],
  minify: true,
  sourcemap: false,
  plugins: [externalIndexPlugin],
  banner: {
    js: '/* Tipo Vite Plugin — Zero-CLS Virtual Font CSS (https://github.com/roier/tipo) | MIT License */',
  },
});

function reportBundle(filename) {
  const fullPath = path.join(distDir, filename);
  const raw = fs.readFileSync(fullPath);
  const gzBytes = gzipSync(raw, { level: 9 }).byteLength;
  console.log(
    `Built dist/${filename} (${(raw.byteLength / 1024).toFixed(1)} kB raw, ${(gzBytes / 1024).toFixed(1)} kB gzipped)`,
  );
}

reportBundle('index.mjs');
reportBundle('vite.mjs');

if (indexResult.warnings.length > 0) {
  console.warn('esbuild index warnings:', indexResult.warnings);
}
if (viteResult.warnings.length > 0) {
  console.warn('esbuild vite warnings:', viteResult.warnings);
}
