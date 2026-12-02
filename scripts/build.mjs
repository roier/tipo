import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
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

// 2. Bundle browser + Node ESM entrypoint (zero Node builtins, pure JS WOFF1 + WOFF2)
const indexResult = await esbuild.build({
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
});

verifyBrowserClean('index.mjs');

// 3. Bundle minified browser CDN entrypoint (dist/tipo.min.js — ESM + globalThis.Tipo)
const cdnEntrySource = [
  "import * as Tipo from './src/index.ts';",
  "export * from './src/index.ts';",
  'export default Tipo;',
  "if (typeof globalThis !== 'undefined' && !('Tipo' in globalThis)) {",
  '  Object.defineProperty(globalThis, "Tipo", { value: Tipo, configurable: true, enumerable: false });',
  '}',
].join('\n');

const cdnResult = await esbuild.build({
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
    js: '/* Tipo v1.2.0 CDN — https://lab.roier.systems/tipo | MIT */',
  },
});

verifyBrowserClean('tipo.min.js');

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
  treeShaking: true,
  sourcemap: false,
  plugins: [externalIndexPlugin],
  banner: {
    js: '/* Tipo Vite Plugin — Zero-CLS Virtual Font CSS (https://github.com/roier/tipo) | MIT License */',
  },
});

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
