import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 1. Emit TypeScript declaration files (.d.ts)
execFileSync(
  path.join(root, 'node_modules/.bin/tsc'),
  ['--emitDeclarationOnly', '--declaration', '--outDir', distDir],
  { cwd: root, stdio: 'inherit' },
);

// 2. Bundle browser + Node ESM entrypoint (zero Node builtins, pure JS WOFF1 + WOFF2)
const result = await esbuild.build({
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

// 3. Verify browser compatibility (no accidental Node builtin imports)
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

const outBytes = fs.statSync(path.join(distDir, 'index.mjs')).size;
const { gzipSync } = await import('node:zlib');
const gzBytes = gzipSync(bundleText, { level: 9 }).byteLength;

console.log(
  `Built dist/index.mjs (${(outBytes / 1024).toFixed(1)} kB raw, ${(gzBytes / 1024).toFixed(1)} kB gzipped)`,
);
if (result.warnings.length > 0) {
  console.warn('esbuild warnings:', result.warnings);
}
