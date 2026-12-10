import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const tsgoBin = path.join(
  root,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsgo.cmd' : 'tsgo',
);

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const forbiddenNodePatterns = [
  /from\s+["']node:/,
  /require\s*\(\s*["'](?:fs|path|zlib|crypto|os|stream|buffer|node:)/,
];

function verifyBrowserClean(filename) {
  const bundleText = fs.readFileSync(path.join(distDir, filename), 'utf8');
  for (const pattern of forbiddenNodePatterns) {
    if (pattern.test(bundleText)) {
      throw new Error(`Browser compatibility check failed: matched ${pattern} in dist/${filename}`);
    }
  }
}

const cdnEntrySource = [
  "import * as Tipo from './src/index.ts';",
  "export * from './src/index.ts';",
  'export default Tipo;',
  "if (typeof globalThis !== 'undefined' && !('Tipo' in globalThis)) {",
  '  Object.defineProperty(globalThis, "Tipo", { value: Tipo, configurable: true, enumerable: false });',
  '}',
].join('\n');

const externalIndexPlugin = {
  name: 'external-tipo-index',
  setup(build) {
    build.onResolve({ filter: /^\.\/index\.js$/ }, () => ({
      path: './index.mjs',
      external: true,
    }));
  },
};

// Run TypeScript declaration emit (tsgo) and all esbuild bundles concurrently
const [tsgoResult, indexResult, cdnResult, viteResult, postcssResult] = await Promise.all([
  // 1. Emit TypeScript declaration files (.d.ts) for index + vite + postcss
  execFileAsync(tsgoBin, ['--emitDeclarationOnly', '--declaration', '--outDir', distDir], {
    cwd: root,
    shell: process.platform === 'win32',
  }),

  // 2. Bundle browser + Node ESM entrypoint (zero Node builtins, pure JS WOFF1 + WOFF2)
  esbuild.build({
    entryPoints: [path.join(root, 'src/index.ts')],
    outfile: path.join(distDir, 'index.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    minify: true,
    treeShaking: true,
    sourcemap: false,
    metafile: true,
    banner: {
      js: '/* Tipo — Zero-CLS Font Metric & Fallback CSS Generator (https://github.com/roier/tipo) | MIT License */',
    },
  }),

  // 3. Bundle minified browser CDN entrypoint (dist/tipo.min.js — ESM + globalThis.Tipo)
  esbuild.build({
    stdin: {
      contents: cdnEntrySource,
      resolveDir: root,
      sourcefile: 'tipo-cdn-entry.ts',
      loader: 'ts',
    },
    outfile: path.join(distDir, 'tipo.min.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    minify: true,
    treeShaking: true,
    legalComments: 'none',
    sourcemap: false,
    metafile: true,
    banner: {
      js: `/* Tipo v${pkg.version} CDN — https://lab.roier.systems/tipo | MIT */`,
    },
  }),

  // 4. Bundle Node-only Vite plugin subpath export (dist/vite.mjs), sharing dist/index.mjs
  esbuild.build({
    entryPoints: [path.join(root, 'src/vite.ts')],
    outfile: path.join(distDir, 'vite.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: ['node18'],
    minify: true,
    treeShaking: true,
    sourcemap: false,
    plugins: [externalIndexPlugin],
    banner: {
      js: '/* Tipo Vite Plugin — Zero-CLS Virtual Font CSS (https://github.com/roier/tipo) | MIT License */',
    },
  }),

  // 5. Bundle Node-only PostCSS plugin subpath export (dist/postcss.mjs), sharing dist/index.mjs
  esbuild.build({
    entryPoints: [path.join(root, 'src/postcss.ts')],
    outfile: path.join(distDir, 'postcss.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: ['node18'],
    minify: true,
    treeShaking: true,
    sourcemap: false,
    plugins: [externalIndexPlugin],
    banner: {
      js: '/* Tipo PostCSS Plugin — Zero-CLS Font CSS (https://github.com/roier/tipo) | MIT License */',
    },
  }),
]);

if (tsgoResult.stdout) process.stdout.write(tsgoResult.stdout);
if (tsgoResult.stderr) process.stderr.write(tsgoResult.stderr);

// Emit sibling .d.mts shims so ESM consumers and bin/tipo.mjs get strict types for .mjs imports
fs.writeFileSync(path.join(distDir, 'index.d.mts'), "export * from './index.js';\n", 'utf8');
fs.writeFileSync(
  path.join(distDir, 'vite.d.mts'),
  "export * from './vite.js';\nexport { default } from './vite.js';\n",
  'utf8',
);
fs.writeFileSync(
  path.join(distDir, 'postcss.d.mts'),
  "export * from './postcss.js';\nexport { default } from './postcss.js';\n",
  'utf8',
);

verifyBrowserClean('index.mjs');
verifyBrowserClean('tipo.min.js');

function measureBundle(filename) {
  const fullPath = path.join(distDir, filename);
  const raw = fs.readFileSync(fullPath);
  const gz = gzipSync(raw, { level: 9 }).byteLength;
  const br = brotliCompressSync(raw, {
    params: {
      [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
      [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
    },
  }).byteLength;
  return {
    file: `dist/${filename}`,
    rawBytes: raw.byteLength,
    gzBytes: gz,
    brBytes: br,
  };
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB`;
}

const rows = [
  measureBundle('index.mjs'),
  measureBundle('tipo.min.js'),
  measureBundle('vite.mjs'),
  measureBundle('postcss.mjs'),
];

console.log('\nTipo Bundle Size Report:');
console.log('┌──────────────────┬──────────────┬──────────────┬──────────────┐');
console.log('│ Artifact         │ Raw          │ Gzip (L9)    │ Brotli (Q11) │');
console.log('├──────────────────┼──────────────┼──────────────┼──────────────┤');
for (const row of rows) {
  console.log(
    `│ ${row.file.padEnd(16)} │ ${formatKb(row.rawBytes).padStart(12)} │ ${formatKb(row.gzBytes).padStart(12)} │ ${formatKb(row.brBytes).padStart(12)} │`,
  );
}
console.log('└──────────────────┴──────────────┴──────────────┴──────────────┘\n');

if (indexResult.warnings.length > 0) {
  console.warn('esbuild index warnings:', indexResult.warnings);
}
if (cdnResult.warnings.length > 0) {
  console.warn('esbuild cdn warnings:', cdnResult.warnings);
}
if (viteResult.warnings.length > 0) {
  console.warn('esbuild vite warnings:', viteResult.warnings);
}
if (postcssResult.warnings.length > 0) {
  console.warn('esbuild postcss warnings:', postcssResult.warnings);
}
