import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

import {
  analyzeFontBuffer,
  assertClsBudget,
  AUDIT_RATINGS,
  calculateFallbackMetrics,
  CHARSET_PRESETS,
  DEFAULT_CLS_BUDGET,
  detectFontFormat,
  evaluateClsBudget,
  FALLBACK_FONT_NAMES,
  FALLBACK_FONTS,
  generateBatchFallbackCss,
  generateFallbackCss,
  generateInstallSnippets,
  generateShopifyLiquidSnippet,
  INSTALL_TARGETS,
  OUTPUT_FORMATS,
  parseFont,
  recommendFallback,
  resolveFallbackProfile,
  resolveFallbackProfiles,
  TipoError,
} from '../dist/index.mjs';
import tipoPluginDefault, { tipoPlugin } from '../dist/vite.mjs';
import tipoPostcssDefault, { tipoPostcss } from '../dist/postcss.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cliPath = path.join(rootDir, 'bin/tipo.mjs');

const LIBERATION_DIR = '/usr/share/fonts/truetype/liberation';
const LIBERATION_SANS = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf';
const LIBERATION_SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf';
const LIBERATION_MONO = '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf';
const MEZCALMUR_FONTS_DIR = '/workspaces/mezcalmur-shop/public/fonts';
const BUENDIA_FONTS_DIR = '/workspaces/buendia-records-shop/public/fonts';
const XINU_FONTS_DIR = '/workspaces/xinu/xinu-h2/public/fonts';

/**
 * Wraps a real SFNT (.ttf/.otf) binary into a spec-compliant WOFF 1.0 (.woff) buffer
 * with zlib-compressed tables so we can verify WOFF 1.0 parsing end-to-end against real fonts.
 */
function convertSfntToWoff1(sfntBytes) {
  const view = new DataView(sfntBytes.buffer, sfntBytes.byteOffset, sfntBytes.byteLength);
  const flavor = view.getUint32(0, false);
  const numTables = view.getUint16(4, false);

  const tables = [];
  for (let i = 0; i < numTables; i += 1) {
    const recOffset = 12 + i * 16;
    const tag = sfntBytes.subarray(recOffset, recOffset + 4);
    const checksum = view.getUint32(recOffset + 4, false);
    const offset = view.getUint32(recOffset + 8, false);
    const origLength = view.getUint32(recOffset + 12, false);
    const raw = sfntBytes.subarray(offset, offset + origLength);
    const compressed = new Uint8Array(deflateSync(raw));
    const useCompressed = compressed.byteLength < origLength;
    const payload = useCompressed ? compressed : raw;
    tables.push({ tag, checksum, origLength, payload });
  }

  const headerSize = 44;
  const dirSize = numTables * 20;
  let dataOffset = headerSize + dirSize;
  const paddedEntries = tables.map((t) => {
    const entryOffset = dataOffset;
    const paddedLen = (t.payload.byteLength + 3) & ~3;
    dataOffset += paddedLen;
    return { ...t, offset: entryOffset, paddedLen };
  });

  const totalLength = dataOffset;
  const out = new Uint8Array(totalLength);
  const outView = new DataView(out.buffer);

  // WOFF 1.0 header
  out.set([0x77, 0x4f, 0x46, 0x46], 0); // 'wOFF'
  outView.setUint32(4, flavor, false);
  outView.setUint32(8, totalLength, false);
  outView.setUint16(12, numTables, false);
  outView.setUint16(14, 0, false); // reserved
  outView.setUint32(16, sfntBytes.byteLength, false);
  outView.setUint16(20, 1, false);
  outView.setUint16(22, 0, false);

  // Table directory & payloads
  paddedEntries.forEach((entry, idx) => {
    const dirPos = headerSize + idx * 20;
    out.set(entry.tag, dirPos);
    outView.setUint32(dirPos + 4, entry.offset, false);
    outView.setUint32(dirPos + 8, entry.payload.byteLength, false);
    outView.setUint32(dirPos + 12, entry.origLength, false);
    outView.setUint32(dirPos + 16, entry.checksum, false);
    out.set(entry.payload, entry.offset);
  });

  return out;
}

function toPureArrayBuffer(nodeBuffer) {
  return nodeBuffer.buffer.slice(nodeBuffer.byteOffset, nodeBuffer.byteOffset + nodeBuffer.byteLength);
}

/**
 * Builds a spec-compliant OpenType `fvar` binary table and grafts it into a real SFNT (.ttf/.otf)
 * binary so we can deterministically test variable font axis parsing & CSS weight ranges.
 */
function injectFvarTableIntoSfnt(sfntBytes, axes) {
  const fvarSize = 16 + axes.length * 20;
  const fvar = new Uint8Array(fvarSize);
  const fvarView = new DataView(fvar.buffer);
  fvarView.setUint16(0, 1, false); // majorVersion
  fvarView.setUint16(2, 0, false); // minorVersion
  fvarView.setUint16(4, 16, false); // axesArrayOffset
  fvarView.setUint16(6, 2, false); // reserved
  fvarView.setUint16(8, axes.length, false); // axisCount
  fvarView.setUint16(10, 20, false); // axisSize
  fvarView.setUint16(12, 0, false); // instanceCount
  fvarView.setUint16(14, 0, false); // instanceSize

  axes.forEach((axis, idx) => {
    const pos = 16 + idx * 20;
    for (let c = 0; c < 4; c += 1) {
      fvar[pos + c] = axis.tag.charCodeAt(c);
    }
    fvarView.setInt32(pos + 4, Math.round(axis.minValue * 65536), false);
    fvarView.setInt32(pos + 8, Math.round(axis.defaultValue * 65536), false);
    fvarView.setInt32(pos + 12, Math.round(axis.maxValue * 65536), false);
    fvarView.setUint16(pos + 16, axis.flags ?? 0, false);
    fvarView.setUint16(pos + 18, axis.axisNameID ?? 256 + idx, false);
  });

  const view = new DataView(sfntBytes.buffer, sfntBytes.byteOffset, sfntBytes.byteLength);
  const scaler = view.getUint32(0, false);
  const origNumTables = view.getUint16(4, false);

  const tables = [];
  for (let i = 0; i < origNumTables; i += 1) {
    const recOffset = 12 + i * 16;
    const tag = String.fromCharCode(
      sfntBytes[recOffset],
      sfntBytes[recOffset + 1],
      sfntBytes[recOffset + 2],
      sfntBytes[recOffset + 3],
    );
    if (tag === 'fvar') continue;
    const checksum = view.getUint32(recOffset + 4, false);
    const offset = view.getUint32(recOffset + 8, false);
    const length = view.getUint32(recOffset + 12, false);
    tables.push({ tag, checksum, data: sfntBytes.subarray(offset, offset + length) });
  }
  tables.push({ tag: 'fvar', checksum: 0, data: fvar });
  tables.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));

  const numTables = tables.length;
  const headerAndDirSize = 12 + numTables * 16;
  let totalSize = headerAndDirSize;
  const placed = tables.map((t) => {
    const offset = totalSize;
    const padded = (t.data.byteLength + 3) & ~3;
    totalSize += padded;
    return { ...t, offset };
  });

  const out = new Uint8Array(totalSize);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, scaler, false);
  outView.setUint16(4, numTables, false);
  const maxPow2 = 1 << Math.floor(Math.log2(numTables));
  outView.setUint16(6, maxPow2 * 16, false);
  outView.setUint16(8, Math.floor(Math.log2(numTables)), false);
  outView.setUint16(10, numTables * 16 - maxPow2 * 16, false);

  placed.forEach((t, idx) => {
    const recPos = 12 + idx * 16;
    for (let c = 0; c < 4; c += 1) {
      out[recPos + c] = t.tag.charCodeAt(c);
    }
    outView.setUint32(recPos + 4, t.checksum, false);
    outView.setUint32(recPos + 8, t.offset, false);
    outView.setUint32(recPos + 12, t.data.byteLength, false);
    out.set(t.data, t.offset);
  });

  return out;
}

describe('Tipo — format detection & error handling', () => {
  it('rejects empty or too-short input with TipoError(EMPTY_INPUT)', () => {
    assert.throws(
      () => parseFont(new ArrayBuffer(0)),
      (err) => err instanceof TipoError && err.code === 'EMPTY_INPUT',
    );
    assert.throws(
      () => detectFontFormat(new Uint8Array([1, 2, 3])),
      (err) => err instanceof TipoError && err.code === 'EMPTY_INPUT',
    );
  });

  it('rejects non-font binaries with TipoError(UNSUPPORTED_FORMAT)', () => {
    const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html></html>');
    assert.throws(
      () => parseFont(htmlBytes),
      (err) => err instanceof TipoError && err.code === 'UNSUPPORTED_FORMAT',
    );
  });

  it('rejects truncated WOFF1 and WOFF2 headers cleanly', () => {
    const badWoff1 = new Uint8Array(20);
    badWoff1.set([0x77, 0x4f, 0x46, 0x46], 0); // 'wOFF'
    assert.throws(
      () => parseFont(badWoff1),
      (err) => err instanceof TipoError && err.code === 'CORRUPT_HEADER',
    );

    const badWoff2 = new Uint8Array(24);
    badWoff2.set([0x77, 0x4f, 0x46, 0x32], 0); // 'wOF2'
    assert.throws(
      () => parseFont(badWoff2),
      (err) => err instanceof TipoError && err.code === 'CORRUPT_HEADER',
    );
  });

  it('rejects unknown fallback font names with TipoError(UNKNOWN_FALLBACK)', () => {
    assert.throws(
      () => resolveFallbackProfile('Comic Papyrus Sans'),
      (err) => err instanceof TipoError && err.code === 'UNKNOWN_FALLBACK',
    );
  });
});

describe('Tipo — real TTF, WOFF 1.0, OTF, and WOFF 2.0 metric extraction', () => {
  it('extracts exact metrics from Liberation Sans (.ttf) and matches Arial ~100% size-adjust', () => {
    assert.ok(fs.existsSync(LIBERATION_SANS), 'Expected system LiberationSans-Regular.ttf');
    const arrayBuffer = toPureArrayBuffer(fs.readFileSync(LIBERATION_SANS));
    const parsed = parseFont(arrayBuffer);

    assert.equal(parsed.format, 'ttf');
    assert.equal(parsed.family, 'Liberation Sans');
    assert.equal(parsed.unitsPerEm, 2048);
    assert.equal(parsed.ascent, 1854);
    assert.equal(parsed.descent, -434);
    assert.equal(parsed.lineGap, 67);
    assert.equal(parsed.category, 'sans-serif');
    assert.equal(parsed.isMonospace, false);
    assert.equal(parsed.charWidthSample.method, 'cmap-hmtx-en-es');
    assert.ok(parsed.charWidthSample.coverage > 0.99);

    const calc = calculateFallbackMetrics(parsed, 'Arial');
    assert.ok(
      Math.abs(calc.overrides.sizeAdjust - 1) < 0.005,
      `Expected Liberation Sans vs Arial sizeAdjust ≈ 1.00, got ${calc.overrides.sizeAdjust}`,
    );
    assert.equal(calc.comparison.deltas.lineHeightAfterPercent, 0);
    assert.equal(calc.comparison.deltas.widthAfterPercent, 0);
  });

  it('extracts exact metrics from Liberation Serif (.ttf) and Liberation Mono (.ttf)', () => {
    const serif = parseFont(toPureArrayBuffer(fs.readFileSync(LIBERATION_SERIF)));
    assert.equal(serif.category, 'serif');
    const serifCalc = calculateFallbackMetrics(serif, 'Times New Roman');
    assert.ok(Math.abs(serifCalc.overrides.sizeAdjust - 1) < 0.005);

    const mono = parseFont(toPureArrayBuffer(fs.readFileSync(LIBERATION_MONO)));
    assert.equal(mono.isMonospace, true);
    assert.equal(mono.category, 'monospace');
    assert.equal(recommendFallback(mono).name, 'Courier New');
    const monoCalc = calculateFallbackMetrics(mono, 'Courier New');
    assert.ok(Math.abs(monoCalc.overrides.sizeAdjust - 1) < 0.005);
  });

  it('parses WOFF 1.0 (.woff) with zlib decompression identically to its source .ttf', () => {
    const ttfBytes = new Uint8Array(fs.readFileSync(LIBERATION_SANS));
    const woff1Bytes = convertSfntToWoff1(ttfBytes);

    assert.equal(detectFontFormat(woff1Bytes), 'woff');
    const fromTtf = parseFont(ttfBytes);
    const fromWoff1 = parseFont(woff1Bytes);

    assert.equal(fromWoff1.format, 'woff');
    assert.equal(fromWoff1.family, fromTtf.family);
    assert.equal(fromWoff1.unitsPerEm, fromTtf.unitsPerEm);
    assert.equal(fromWoff1.ascent, fromTtf.ascent);
    assert.equal(fromWoff1.descent, fromTtf.descent);
    assert.equal(fromWoff1.lineGap, fromTtf.lineGap);
    assert.equal(fromWoff1.weightedAvgCharWidth, fromTtf.weightedAvgCharWidth);
    assert.equal(fromWoff1.capHeight, fromTtf.capHeight);
    assert.equal(fromWoff1.xHeight, fromTtf.xHeight);
  });

  it('parses real .otf and .woff2 of the same font with identical layout metrics', () => {
    const otfPath = path.join(BUENDIA_FONTS_DIR, 'AGaramondPro-BoldItalic.otf');
    const woff2Path = path.join(BUENDIA_FONTS_DIR, 'AGaramondPro-BoldItalic.woff2');
    if (!fs.existsSync(otfPath) || !fs.existsSync(woff2Path)) return;

    const fromOtf = parseFont(toPureArrayBuffer(fs.readFileSync(otfPath)));
    const fromWoff2 = parseFont(toPureArrayBuffer(fs.readFileSync(woff2Path)));

    assert.equal(fromOtf.format, 'otf');
    assert.equal(fromWoff2.format, 'woff2');
    assert.equal(fromWoff2.unitsPerEm, fromOtf.unitsPerEm);
    assert.equal(fromWoff2.ascent, fromOtf.ascent);
    assert.equal(fromWoff2.descent, fromOtf.descent);
    assert.equal(fromWoff2.lineGap, fromOtf.lineGap);
    assert.equal(fromWoff2.weightedAvgCharWidth, fromOtf.weightedAvgCharWidth);
    assert.equal(fromWoff2.weight, fromOtf.weight);
    assert.equal(fromWoff2.style, 'italic');

    const otfCalc = calculateFallbackMetrics(fromOtf, 'Georgia');
    const woff2Calc = calculateFallbackMetrics(fromWoff2, 'Georgia');
    assert.equal(woff2Calc.overrides.sizeAdjustPercent, otfCalc.overrides.sizeAdjustPercent);
    assert.equal(woff2Calc.overrides.ascentOverridePercent, otfCalc.overrides.ascentOverridePercent);
    assert.equal(woff2Calc.overrides.descentOverridePercent, otfCalc.overrides.descentOverridePercent);
    assert.equal(woff2Calc.overrides.lineGapOverridePercent, otfCalc.overrides.lineGapOverridePercent);
  });

  it('parses all real production .woff2 fonts from mezcalmur-shop with valid 70%–135% size-adjust and CSS', (t) => {
    if (!fs.existsSync(MEZCALMUR_FONTS_DIR)) {
      t.skip('mezcalmur-shop workspace fonts not mounted in CI');
      return;
    }
    const fontFiles = fs
      .readdirSync(MEZCALMUR_FONTS_DIR)
      .filter((f) => f.endsWith('.woff2') && !f.includes('latin-ext'));
    assert.ok(fontFiles.length >= 4, 'Expected at least 4 latin .woff2 files');

    for (const file of fontFiles) {
      const fullPath = path.join(MEZCALMUR_FONTS_DIR, file);
      const parsed = parseFont(toPureArrayBuffer(fs.readFileSync(fullPath)));
      assert.equal(parsed.format, 'woff2');
      assert.ok(parsed.unitsPerEm >= 500);

      const generated = generateFallbackCss(parsed, {
        src: `/fonts/${file}`,
      });
      const { overrides, comparison, cls } = generated.calculation;
      const pct = overrides.sizeAdjust * 100;

      assert.ok(
        pct >= 70 && pct <= 135,
        `${file}: expected size-adjust in 70%–135%, got ${pct.toFixed(2)}%`,
      );
      assert.ok(
        Math.abs(comparison.adjustedFallback.lineHeight - comparison.webFont.lineHeight) < 0.002,
        `${file}: adjusted line-height must lock to web font line-height`,
      );
      assert.ok(
        Math.abs(comparison.adjustedFallback.avgCharWidth - comparison.webFont.avgCharWidth) < 0.002,
        `${file}: adjusted avgCharWidth must lock to web font avgCharWidth`,
      );
      assert.ok(cls.estimatedClsReductionPercent >= 50 && cls.estimatedClsReductionPercent <= 99.5);
      assert.match(generated.css, /@font-face\s*\{/);
      assert.match(generated.css, /font-display:\s*swap;/);
      assert.match(generated.css, /size-adjust:\s*\d+\.\d{2}%;/);
      assert.match(generated.css, /ascent-override:\s*\d+\.\d{2}%;/);
      assert.match(generated.css, /descent-override:\s*\d+\.\d{2}%;/);
      assert.match(generated.css, /line-gap-override:\s*(?:0%|\d+\.\d{2}%);/);
      assert.match(
        generated.preloadHtml,
        /^<link rel="preload" href="\/fonts\/[^"]+" as="font" type="font\/woff2" crossorigin="anonymous">$/,
      );
    }
  });

  it('parses real production .woff2 fonts from xinu-h2 cleanly', () => {
    if (!fs.existsSync(XINU_FONTS_DIR)) return;
    const files = fs.readdirSync(XINU_FONTS_DIR).filter((f) => f.endsWith('.woff2'));
    for (const file of files) {
      const parsed = parseFont(toPureArrayBuffer(fs.readFileSync(path.join(XINU_FONTS_DIR, file))));
      const out = generateFallbackCss(parsed);
      const pct = out.calculation.overrides.sizeAdjust * 100;
      assert.ok(pct >= 70 && pct <= 135, `${file}: size-adjust ${pct.toFixed(2)}% out of range`);
    }
  });
});

describe('Tipo — built-in fallback profiles & CSS generation', () => {
  it('supports all 11 built-in system fallbacks and case-insensitive aliases', () => {
    assert.equal(FALLBACK_FONT_NAMES.length, 11);
    const parsed = parseFont(fs.readFileSync(LIBERATION_SANS));

    for (const name of FALLBACK_FONT_NAMES) {
      const profile = FALLBACK_FONTS[name];
      assert.ok(profile.unitsPerEm > 0);
      assert.ok(profile.weightedAvgCharWidth > 0);

      const out = generateFallbackCss(parsed, {
        fallback: name.toLowerCase(),
        fontFamily: 'Brand Sans',
        src: '/fonts/brand-sans.woff2',
      });
      assert.equal(out.calculation.fallback.name, name);
      assert.ok(Number.isFinite(out.calculation.overrides.sizeAdjust));
      assert.ok(out.css.includes(`local('${profile.localNames[0]}')`));
      assert.ok(out.fontFamilyStack.includes("'Brand Sans', 'Brand Sans Fallback'"));
    }

    assert.equal(resolveFallbackProfile('helvetica').name, 'Helvetica Neue');
    assert.equal(resolveFallbackProfile('times').name, 'Times New Roman');
    assert.equal(resolveFallbackProfile('courier').name, 'Courier New');
    assert.equal(resolveFallbackProfile('system-ui').name, 'SF Pro');
    assert.equal(resolveFallbackProfile('-apple-system').name, 'SF Pro');
    assert.equal(resolveFallbackProfile('San Francisco').name, 'SF Pro');
    assert.equal(resolveFallbackProfile('segoe-ui').name, 'Segoe UI');
    assert.equal(resolveFallbackProfile('liberation-sans').name, 'Liberation Sans');
    assert.equal(resolveFallbackProfile('noto-sans').name, 'Noto Sans');
  });
});

describe('Tipo — CLI (bin/tipo.mjs)', () => {
  it('prints help and exits 0 on --help', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    const stdout = execFileSync(process.execPath, [cliPath, '--help'], { encoding: 'utf8' });
    assert.ok(stdout.includes(`Tipo v${pkg.version}`));
    assert.match(stdout, /--dir/);
    assert.match(stdout, /--fallback/);
    assert.match(stdout, /--charset/);
    assert.match(stdout, /--format/);
    assert.match(stdout, /--preload-out/);
    assert.match(stdout, /--json/);
  });

  it('generates valid CSS with --fallback, --name, and --src flags', () => {
    const stdout = execFileSync(
      process.execPath,
      [
        cliPath,
        LIBERATION_SANS,
        '--fallback',
        'Arial',
        '--name',
        'Brand Sans',
        '--src',
        '/fonts/brand-sans.woff2',
      ],
      { encoding: 'utf8' },
    );

    assert.match(stdout, /font-family:\s*'Brand Sans';/);
    assert.match(stdout, /font-family:\s*'Brand Sans Fallback';/);
    assert.match(stdout, /src:\s*url\('\/fonts\/brand-sans\.woff2'\)\s*format\('woff2'\);/);
    assert.match(stdout, /src:\s*local\('Arial'\);/);
    assert.match(stdout, /size-adjust:\s*100\.00%;/);
    assert.match(stdout, /ascent-override:\s*90\.53%;/);
    assert.match(stdout, /descent-override:\s*21\.19%;/);
    assert.match(stdout, /line-gap-override:\s*3\.27%;/);
  });

  it('outputs valid structured JSON with --json on a real font file', () => {
    const woff2File = path.join(MEZCALMUR_FONTS_DIR, 'libre-baskerville-400-normal-latin.woff2');
    const targetFile = fs.existsSync(woff2File) ? woff2File : LIBERATION_SERIF;
    const stdout = execFileSync(process.execPath, [cliPath, targetFile, '--json'], {
      encoding: 'utf8',
    });

    const data = JSON.parse(stdout);
    if (fs.existsSync(woff2File)) {
      assert.equal(data.calculation.font.format, 'woff2');
      assert.equal(data.calculation.font.family, 'Libre Baskerville');
    } else {
      assert.equal(data.calculation.font.format, 'ttf');
      assert.equal(data.calculation.font.family, 'Liberation Serif');
    }
    assert.ok(data.calculation.overrides.sizeAdjust > 0.7 && data.calculation.overrides.sizeAdjust < 1.35);
    assert.ok(data.calculation.audit && typeof data.calculation.audit.rating === 'string');
    assert.ok(Array.isArray(data.calculation.audit.warnings));
    assert.ok(typeof data.css === 'string' && data.css.includes('@font-face'));
    assert.ok(typeof data.preloadHtml === 'string' && data.preloadHtml.includes('rel="preload"'));
  });

  it('writes CSS to disk with --out and exits 0', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tipo-cli-test-'));
    const outFile = path.join(tmpDir, 'brand-font.css');
    try {
      execFileSync(
        process.execPath,
        [cliPath, LIBERATION_SERIF, '--fallback', 'Georgia', '--out', outFile],
        { encoding: 'utf8' },
      );
      assert.ok(fs.existsSync(outFile));
      const written = fs.readFileSync(outFile, 'utf8');
      assert.match(written, /@font-face/);
      assert.match(written, /local\('Georgia'\)/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('exits non-zero for missing input file', () => {
    let exitCode = 0;
    try {
      execFileSync(process.execPath, [cliPath, '/nonexistent/path/font.ttf'], {
        stdio: 'pipe',
      });
    } catch (err) {
      exitCode = err.status ?? 1;
    }
    assert.notEqual(exitCode, 0);
  });

  it('supports --format tailwind, --format panda, and --charset flags via CLI', () => {
    const twStdout = execFileSync(
      process.execPath,
      [
        cliPath,
        LIBERATION_SANS,
        '--name',
        'Brand Sans',
        '--src',
        '/fonts/brand-sans.woff2',
        '--format',
        'tailwind',
        '--charset',
        'latin-ext',
      ],
      { encoding: 'utf8' },
    );
    assert.match(twStdout, /@font-face\s*\{/);
    assert.match(twStdout, /@theme\s*\{/);
    assert.match(twStdout, /--font-brand-sans:\s*"Brand Sans", "Brand Sans Fallback", sans-serif;/);
    assert.match(twStdout, /charset latin-ext/);

    const pandaStdout = execFileSync(
      process.execPath,
      [
        cliPath,
        LIBERATION_SANS,
        '--name',
        'Brand Sans',
        '--format',
        'panda',
        '--charset',
        'cjk',
      ],
      { encoding: 'utf8' },
    );
    assert.match(pandaStdout, /@font-face\s*\{/);
    assert.match(pandaStdout, /tokens:\s*\{/);
    assert.match(pandaStdout, /fonts:\s*\{/);
    assert.match(
      pandaStdout,
      /'brand-sans':\s*\{\s*value:\s*\['"Brand Sans"', '"Brand Sans Fallback"', 'sans-serif'\],/,
    );

    const jsonStdout = execFileSync(
      process.execPath,
      [cliPath, LIBERATION_SANS, '--charset', 'cjk', '--format', 'tailwind', '--json'],
      { encoding: 'utf8' },
    );
    const parsedJson = JSON.parse(jsonStdout);
    assert.equal(parsedJson.charset, 'cjk');
    assert.equal(parsedJson.format, 'tailwind');
    assert.equal(parsedJson.calculation.charset, 'cjk');
    assert.equal(parsedJson.calculation.font.charset, 'cjk');
    assert.equal(parsedJson.calculation.font.charWidthSample.method, 'cmap-hmtx-cjk');
  });
});

describe('Tipo v1.1 — Variable font (fvar) axis parsing', () => {
  it('parses OpenType fvar axes (wght, wdth, opsz, slnt) and emits font-weight range in @font-face', () => {
    const baseTtf = new Uint8Array(fs.readFileSync(LIBERATION_SANS));
    const staticParsed = analyzeFontBuffer(baseTtf);
    assert.equal(staticParsed.variable?.isVariable, false);
    assert.deepEqual(staticParsed.variable?.axes, []);
    assert.equal(staticParsed.tables.fvar, null);

    const varTtf = injectFvarTableIntoSfnt(baseTtf, [
      { tag: 'wght', minValue: 100, defaultValue: 400, maxValue: 900 },
      { tag: 'wdth', minValue: 75, defaultValue: 100, maxValue: 125 },
      { tag: 'opsz', minValue: 8, defaultValue: 14, maxValue: 144 },
      { tag: 'slnt', minValue: -12, defaultValue: 0, maxValue: 0 },
    ]);

    const parsed = analyzeFontBuffer(varTtf);
    assert.equal(parsed.variable?.isVariable, true);
    assert.deepEqual(parsed.variable?.weightRange, [100, 900]);
    assert.equal(parsed.tables.fvar?.axesCount, 4);
    assert.equal(parsed.tables.fvar?.axisSize, 20);
    assert.deepEqual(
      parsed.variable?.axes.map((a) => ({
        tag: a.tag,
        minValue: a.minValue,
        defaultValue: a.defaultValue,
        maxValue: a.maxValue,
      })),
      [
        { tag: 'wght', minValue: 100, defaultValue: 400, maxValue: 900 },
        { tag: 'wdth', minValue: 75, defaultValue: 100, maxValue: 125 },
        { tag: 'opsz', minValue: 8, defaultValue: 14, maxValue: 144 },
        { tag: 'slnt', minValue: -12, defaultValue: 0, maxValue: 0 },
      ],
    );

    const autoCss = generateFallbackCss(parsed, {
      fontFamily: 'Variable Sans',
      src: '/fonts/variable-sans.woff2',
    });
    assert.match(autoCss.primaryFontFaceCss, /font-weight:\s*100 900;/);
    assert.match(autoCss.css, /Variable axes: wght\(100\.\.900\)/);

    const explicitCss = generateFallbackCss(parsed, {
      fontFamily: 'Variable Sans',
      fontWeight: 600,
    });
    assert.match(explicitCss.primaryFontFaceCss, /font-weight:\s*600;/);

    // Also verify WOFF 1.0 preserves fvar table extraction identically
    const varWoff1 = convertSfntToWoff1(varTtf);
    const parsedWoff1 = analyzeFontBuffer(varWoff1);
    assert.equal(parsedWoff1.format, 'woff');
    assert.equal(parsedWoff1.variable?.isVariable, true);
    assert.deepEqual(parsedWoff1.variable?.weightRange, [100, 900]);
    assert.equal(parsedWoff1.variable?.axes.length, 4);
  });
});

describe('Tipo v1.1 — Charset & language weighting (en-es, latin-ext, cjk)', () => {
  it('computes distinct weighted advance widths and metadata across all 3 charset presets', () => {
    assert.deepEqual([...CHARSET_PRESETS], ['en-es', 'latin-ext', 'cjk']);
    const buf = fs.readFileSync(LIBERATION_SANS);

    const enEs = analyzeFontBuffer(buf, { charset: 'en-es' });
    const latinExt = analyzeFontBuffer(buf, { charset: 'latin-ext' });
    const cjk = analyzeFontBuffer(buf, { charset: 'cjk' });

    assert.equal(enEs.charset, 'en-es');
    assert.equal(enEs.charWidthSample.charset, 'en-es');
    assert.equal(enEs.charWidthSample.method, 'cmap-hmtx-en-es');

    assert.equal(latinExt.charset, 'latin-ext');
    assert.equal(latinExt.charWidthSample.charset, 'latin-ext');
    assert.equal(latinExt.charWidthSample.method, 'cmap-hmtx-latin-ext');

    assert.equal(cjk.charset, 'cjk');
    assert.equal(cjk.charWidthSample.charset, 'cjk');
    assert.equal(cjk.charWidthSample.method, 'cmap-hmtx-cjk');

    // Proportional widths shift upwards from en-es -> latin-ext -> cjk (fewer spaces, more numerals/uppercase)
    assert.ok(latinExt.weightedAvgCharWidth > enEs.weightedAvgCharWidth);
    assert.ok(cjk.weightedAvgCharWidth > latinExt.weightedAvgCharWidth);

    // Calibrated fallback metrics keep Liberation Sans vs Arial size-adjust ≈ 1.0 across all 3 presets
    for (const parsed of [enEs, latinExt, cjk]) {
      const calc = calculateFallbackMetrics(parsed, 'Arial');
      assert.equal(calc.charset, parsed.charset);
      assert.ok(
        Math.abs(calc.overrides.sizeAdjust - 1) < 0.005,
        `charset ${parsed.charset}: expected sizeAdjust ≈ 1.0, got ${calc.overrides.sizeAdjust}`,
      );
      const out = generateFallbackCss(calc);
      assert.equal(out.charset, parsed.charset);
    }

    assert.throws(
      () => analyzeFontBuffer(buf, { charset: 'klingon' }),
      (err) => err instanceof TipoError && err.code === 'INVALID_OPTION',
    );
  });
});

describe('Tipo v1.1 — Output formats (css, tailwind, panda)', () => {
  it('generates standard CSS, Tailwind CSS v4 @theme, and Panda CSS tokens.fonts snippets', () => {
    assert.deepEqual([...OUTPUT_FORMATS], ['css', 'tailwind', 'panda']);
    const parsed = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));

    const cssOut = generateFallbackCss(parsed, {
      format: 'css',
      fontFamily: 'Brand Sans',
      src: '/fonts/brand-sans.woff2',
    });
    assert.equal(cssOut.format, 'css');
    assert.match(cssOut.css, /:root\s*\{\s*--font-brand-sans: 'Brand Sans', 'Brand Sans Fallback', sans-serif;/);

    const twOut = generateFallbackCss(parsed, {
      format: 'tailwind',
      fontFamily: 'Brand Sans',
      src: '/fonts/brand-sans.woff2',
    });
    assert.equal(twOut.format, 'tailwind');
    assert.match(twOut.css, /@font-face\s*\{/);
    assert.match(
      twOut.css,
      /@theme\s*\{\s*--font-brand-sans: "Brand Sans", "Brand Sans Fallback", sans-serif;\s*\}/,
    );
    assert.equal(
      twOut.themeSnippet,
      '@theme {\n  --font-brand-sans: "Brand Sans", "Brand Sans Fallback", sans-serif;\n}',
    );

    const pandaOut = generateFallbackCss(parsed, {
      format: 'panda',
      fontFamily: 'Editorial',
      src: '/fonts/editorial.woff2',
    });
    assert.equal(pandaOut.format, 'panda');
    assert.match(pandaOut.css, /@font-face\s*\{/);
    assert.match(
      pandaOut.css,
      /tokens:\s*\{\s*fonts:\s*\{\s*editorial:\s*\{\s*value:\s*\['"Editorial"', '"Editorial Fallback"', 'sans-serif'\],/,
    );
    assert.ok(pandaOut.themeSnippet?.includes('tokens: {'));

    // Backwards compatibility: legacy binary format override ('woff2') still outputs 'css'
    const legacyOut = generateFallbackCss(parsed, {
      format: 'woff2',
      fontFamily: 'Legacy Sans',
    });
    assert.equal(legacyOut.format, 'css');
    assert.match(legacyOut.primaryFontFaceCss, /format\('woff2'\)/);
  });
});

describe('Tipo v1.1 — Vite plugin (@roier/tipo/vite)', () => {
  it('resolves virtual:tipo-fonts.css and generates zero-CLS CSS from a real local font', () => {
    assert.equal(tipoPluginDefault, tipoPlugin);

    const woff2File = path.join(MEZCALMUR_FONTS_DIR, 'libre-baskerville-400-normal-latin.woff2');
    const hasWoff2 = fs.existsSync(woff2File);
    const fixtureFile = hasWoff2 ? woff2File : LIBERATION_SERIF;
    const expectedSrc = hasWoff2 ? '/fonts/libre-baskerville.woff2' : '/fonts/liberation-serif.ttf';
    const expectedFormat = hasWoff2 ? 'woff2' : 'truetype';

    const plugin = tipoPlugin({
      fonts: [
        {
          path: fixtureFile,
          fontFamily: 'Libre Baskerville',
          src: expectedSrc,
        },
      ],
      charset: 'latin-ext',
      format: 'tailwind',
    });

    assert.equal(plugin.name, 'tipo:zero-cls-fonts');
    assert.equal(plugin.resolveId('virtual:tipo-fonts.css'), '\0virtual:tipo-fonts.css');
    assert.equal(plugin.resolveId('./other.css'), undefined);

    const css = plugin.load('\0virtual:tipo-fonts.css');
    assert.ok(typeof css === 'string');
    assert.match(css, /@font-face\s*\{/);
    assert.match(css, /font-family:\s*'Libre Baskerville';/);
    assert.match(css, /font-family:\s*'Libre Baskerville Fallback';/);
    assert.ok(css.includes(`src: url('${expectedSrc}') format('${expectedFormat}');`));
    assert.match(css, /size-adjust:\s*\d+\.\d{2}%;/);
    assert.match(css, /ascent-override:\s*\d+\.\d{2}%;/);
    assert.match(css, /descent-override:\s*\d+\.\d{2}%;/);
    assert.match(css, /@theme\s*\{/);
    assert.match(css, /--font-libre-baskerville:\s*"Libre Baskerville", "Libre Baskerville Fallback", serif;/);
    assert.equal(plugin.load('./other.css'), undefined);

    // Verify HMR invalidation on tracked font file update
    let invalidated = false;
    let reloaded = false;
    const mockMod = { id: '\0virtual:tipo-fonts.css' };
    const hmrResult = plugin.handleHotUpdate({
      file: fixtureFile,
      server: {
        moduleGraph: {
          getModuleById: (id) => (id === '\0virtual:tipo-fonts.css' ? mockMod : undefined),
          invalidateModule: (mod) => {
            if (mod === mockMod) invalidated = true;
          },
        },
        ws: {
          send: (payload) => {
            if (payload.type === 'full-reload') reloaded = true;
          },
        },
      },
    });
    assert.deepEqual(hmrResult, []);
    assert.equal(invalidated, true);
    assert.equal(reloaded, true);

    // Verify custom virtualId works
    const customPlugin = tipoPlugin({
      virtualId: 'virtual:brand-fonts.css',
      fonts: [fixtureFile],
    });
    assert.equal(customPlugin.resolveId('virtual:brand-fonts.css'), '\0virtual:brand-fonts.css');
    const customCss = customPlugin.load('\0virtual:brand-fonts.css');
    assert.ok(typeof customCss === 'string' && customCss.includes('size-adjust:'));
  });
});

describe('Tipo v1.2 — Multi-OS fallback profiles & cascades', () => {
  it('provides verified metrics for SF Pro, Segoe UI, Liberation Sans, and Noto Sans', () => {
    const sfPro = FALLBACK_FONTS['SF Pro'];
    const segoeUi = FALLBACK_FONTS['Segoe UI'];
    const liberationSans = FALLBACK_FONTS['Liberation Sans'];
    const notoSans = FALLBACK_FONTS['Noto Sans'];

    assert.equal(sfPro.unitsPerEm, 2048);
    assert.equal(sfPro.ascent, 1980);
    assert.equal(sfPro.descent, -432);
    assert.equal(segoeUi.unitsPerEm, 2048);
    assert.equal(segoeUi.ascent, 2210);
    assert.equal(segoeUi.descent, -514);
    assert.equal(liberationSans.unitsPerEm, 2048);
    assert.equal(liberationSans.ascent, 1854);
    assert.equal(notoSans.unitsPerEm, 1000);
    assert.equal(notoSans.ascent, 1069);
    assert.equal(notoSans.descent, -293);

    // Real LiberationSans-Regular.ttf vs Liberation Sans fallback profile locks 1:1
    const parsed = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const exactCalc = calculateFallbackMetrics(parsed, 'Liberation Sans');
    assert.equal(exactCalc.overrides.sizeAdjust, 1);
    assert.equal(exactCalc.audit.xHeightRatio, 1);
    assert.equal(exactCalc.audit.capHeightRatio, 1);
    assert.equal(exactCalc.audit.ascentDeltaPercent, 0);
    assert.equal(exactCalc.audit.descentDeltaPercent, 0);
    assert.equal(exactCalc.audit.weightedAdvanceDeltaPercent, 0);
    assert.equal(exactCalc.audit.rating, 'excellent');
    assert.deepEqual(exactCalc.audit.warnings, []);
  });

  it('generates per-OS adjusted @font-face cascades for array and comma-separated fallbacks', () => {
    const parsed = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));

    const resolvedFromStr = resolveFallbackProfiles('Arial,"Helvetica Neue", system-ui, Arial');
    assert.deepEqual(
      resolvedFromStr.map((p) => p.name),
      ['Arial', 'Helvetica Neue', 'SF Pro'],
    );

    const cascadeOut = generateFallbackCss(parsed, {
      fontFamily: 'Brand Sans',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
      src: '/fonts/brand-sans.woff2',
    });

    assert.equal(cascadeOut.fallbackCalculations.length, 3);
    assert.deepEqual(cascadeOut.fallbackFamilyNames, [
      'Brand Sans Fallback (SF Pro)',
      'Brand Sans Fallback (Segoe UI)',
      'Brand Sans Fallback (Arial)',
    ]);
    assert.match(cascadeOut.fallbackFontFaceCss, /font-family:\s*'Brand Sans Fallback \(SF Pro\)';/);
    assert.match(cascadeOut.fallbackFontFaceCss, /font-family:\s*'Brand Sans Fallback \(Segoe UI\)';/);
    assert.match(cascadeOut.fallbackFontFaceCss, /font-family:\s*'Brand Sans Fallback \(Arial\)';/);
    assert.equal(
      cascadeOut.fontFamilyStack,
      "'Brand Sans', 'Brand Sans Fallback (SF Pro)', 'Brand Sans Fallback (Segoe UI)', 'Brand Sans Fallback (Arial)', sans-serif",
    );

    // Distinct OS profiles must produce distinct size-adjust percentages
    const adjustValues = new Set(cascadeOut.fallbackCalculations.map((c) => c.overrides.sizeAdjustPercent));
    assert.equal(adjustValues.size, 3);

    // CLI comma-separated multi-fallback cascade
    const cliCss = execFileSync(
      process.execPath,
      [
        cliPath,
        LIBERATION_SANS,
        '--name',
        'Brand Sans',
        '--fallback',
        'Arial,"Helvetica Neue"',
        '--format',
        'tailwind',
      ],
      { encoding: 'utf8' },
    );
    assert.match(cliCss, /font-family:\s*'Brand Sans Fallback \(Arial\)';/);
    assert.match(cliCss, /font-family:\s*'Brand Sans Fallback \(Helvetica Neue\)';/);
    assert.match(
      cliCss,
      /--font-brand-sans:\s*"Brand Sans", "Brand Sans Fallback \(Arial\)", "Brand Sans Fallback \(Helvetica Neue\)", sans-serif;/,
    );
  });
});

describe('Tipo v1.2 — Batch directory & glob grouping mode', () => {
  it('groups Liberation family variants via generateBatchFallbackCss and CLI --dir + --preload-out', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tipo-batch-test-'));
    const outCss = path.join(tmpDir, 'fonts.css');
    const preloadFile = path.join(tmpDir, 'preload.html');

    try {
      execFileSync(
        process.execPath,
        [
          cliPath,
          '--dir',
          LIBERATION_DIR,
          '--fallback',
          'SF Pro,Segoe UI,Arial',
          '--format',
          'tailwind',
          '--out',
          outCss,
          '--preload-out',
          preloadFile,
        ],
        { encoding: 'utf8' },
      );

      const diskLiberationFonts = fs
        .readdirSync(LIBERATION_DIR)
        .filter((f) => /\.(ttf|otf|woff|woff2)$/i.test(f));

      const css = fs.readFileSync(outCss, 'utf8');
      const preload = fs.readFileSync(preloadFile, 'utf8');

      assert.match(
        css,
        new RegExp(`Batch Zero-CLS Stylesheet \\(\\d+ families, ${diskLiberationFonts.length} fonts\\)`),
      );
      assert.match(css, /font-family:\s*'Liberation Sans';/);
      assert.match(css, /font-family:\s*'Liberation Serif';/);
      assert.match(css, /font-family:\s*'Liberation Mono';/);
      assert.match(css, /font-weight:\s*400;/);
      assert.match(css, /font-weight:\s*700;/);
      assert.match(css, /font-style:\s*italic;/);
      assert.match(css, /@theme\s*\{/);
      assert.match(css, /--font-liberation-sans:/);
      assert.match(css, /--font-liberation-serif:/);
      assert.match(css, /--font-liberation-mono:/);

      const preloadLines = preload.trim().split('\n');
      assert.equal(preloadLines.length, diskLiberationFonts.length);
      assert.ok(preloadLines.every((line) => line.includes('<link rel="preload"')));

      // Unexpanded glob argument via CLI --json
      const globPattern = path.join(LIBERATION_DIR, 'LiberationSans-*.ttf');
      const globJson = JSON.parse(
        execFileSync(process.execPath, [cliPath, globPattern, '--json'], { encoding: 'utf8' }),
      );
      assert.equal(globJson.totalFonts, 4);
      assert.equal(globJson.families.length, 1);
      assert.equal(globJson.families[0].fontFamily, 'Liberation Sans');
      assert.equal(globJson.families[0].variants.length, 4);
      assert.deepEqual(
        globJson.families[0].variants.map((v) => `${v.fontStyle}-${v.fontWeight}`),
        ['normal-400', 'normal-700', 'italic-400', 'italic-700'],
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('groups real production .woff2 fonts from mezcalmur-shop via CLI --dir (read-only)', (t) => {
    if (!fs.existsSync(MEZCALMUR_FONTS_DIR)) {
      t.skip('mezcalmur-shop workspace fonts not mounted in CI');
      return;
    }

    const diskWoff2 = fs
      .readdirSync(MEZCALMUR_FONTS_DIR)
      .filter((f) => /\.(woff2|woff|ttf|otf)$/i.test(f));
    if (diskWoff2.length === 0) {
      t.skip('mezcalmur-shop fonts directory has no supported font files');
      return;
    }

    const stdout = execFileSync(
      process.execPath,
      [cliPath, '--dir', MEZCALMUR_FONTS_DIR, '--json'],
      { encoding: 'utf8' },
    );
    const data = JSON.parse(stdout);
    assert.equal(data.totalFonts, diskWoff2.length);
    assert.ok(data.families.length >= 1);

    for (const family of data.families) {
      assert.ok(typeof family.fontFamily === 'string' && family.fontFamily.length > 0);
      assert.ok(Array.isArray(family.variants) && family.variants.length >= 1);
      assert.ok(data.css.includes(`font-family: '${family.fontFamily} Fallback';`));
    }

    // Pure API check matches CLI grouping and generates valid Panda theme tokens
    const apiBatch = generateBatchFallbackCss(
      diskWoff2.map((file) => ({
        fileName: file,
        font: analyzeFontBuffer(fs.readFileSync(path.join(MEZCALMUR_FONTS_DIR, file))),
      })),
      { format: 'panda' },
    );
    assert.equal(apiBatch.families.length, data.families.length);
    assert.deepEqual(
      apiBatch.families.map((f) => f.fontFamily),
      data.families.map((f) => f.fontFamily),
    );
    assert.ok(apiBatch.themeSnippet && apiBatch.themeSnippet.length > 0);
    for (const family of apiBatch.families) {
      const slug = family.fontFamily
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const expectedKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(slug) ? `${slug}:` : `'${slug}':`;
      assert.ok(
        apiBatch.themeSnippet.includes(expectedKey),
        `Expected Panda theme snippet to contain token ${expectedKey}`,
      );
    }
  });
});

describe('Tipo v1.2 — Visual audit report & warning thresholds', () => {
  it('flags excessive fallback deviations with rating=warn and actionable warnings', () => {
    const sans = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const serif = analyzeFontBuffer(fs.readFileSync(LIBERATION_SERIF));

    const goodCalc = calculateFallbackMetrics(sans, 'Arial');
    assert.equal(goodCalc.audit.rating, 'excellent');
    assert.equal(goodCalc.audit.warnings.length, 0);
    assert.ok(goodCalc.audit.xHeightRatio !== null && Math.abs(goodCalc.audit.xHeightRatio - 1) < 0.05);
    assert.ok(goodCalc.audit.capHeightRatio !== null && Math.abs(goodCalc.audit.capHeightRatio - 1) < 0.05);

    // Mismatched monospace fallback for a proportional sans-serif triggers multiple audit warnings
    const mismatched = calculateFallbackMetrics(sans, 'Courier New');
    assert.equal(mismatched.audit.rating, 'warn');
    assert.ok(mismatched.audit.warnings.length >= 2);
    assert.ok(mismatched.audit.warnings.some((w) => /Category mismatch/i.test(w)));
    assert.ok(mismatched.audit.warnings.some((w) => /size-adjust|x-height/i.test(w)));
    assert.ok(Math.abs(mismatched.audit.weightedAdvanceDeltaPercent) > 20);

    // Serif paired with wide sans-serif Verdana also triggers warnings via CLI --json
    const cliJson = JSON.parse(
      execFileSync(process.execPath, [cliPath, LIBERATION_SERIF, '--fallback', 'Verdana', '--json'], {
        encoding: 'utf8',
      }),
    );
    assert.equal(cliJson.calculation.audit.rating, 'warn');
    assert.ok(cliJson.calculation.audit.warnings.some((w) => /Category mismatch/i.test(w)));
    assert.equal(typeof cliJson.calculation.audit.ascentDeltaPercent, 'number');
    assert.equal(typeof cliJson.calculation.audit.descentDeltaPercent, 'number');
    assert.equal(typeof cliJson.calculation.audit.weightedAdvanceDeltaPercent, 'number');

    const serifGood = calculateFallbackMetrics(serif, 'Times New Roman');
    assert.equal(serifGood.audit.rating, 'excellent');
  });
});

describe('Tipo v1.2 — Browser CDN bundle (dist/tipo.min.js) & CLS benchmark', () => {
  it('emits a zero-Node-builtin browser CDN ESM bundle identical in behavior to dist/index.mjs', async () => {
    const cdnPath = path.join(rootDir, 'dist/tipo.min.js');
    assert.ok(fs.existsSync(cdnPath), 'Expected dist/tipo.min.js to be built');

    const rawCode = fs.readFileSync(cdnPath, 'utf8');
    assert.doesNotMatch(rawCode, /from\s+["']node:/);
    assert.doesNotMatch(rawCode, /require\s*\(\s*["'](?:fs|path|zlib|crypto|os|stream|buffer|node:)/);

    const cdnMod = await import('../dist/tipo.min.js');
    assert.equal(typeof cdnMod.analyzeFontBuffer, 'function');
    assert.equal(typeof cdnMod.generateFallbackCss, 'function');
    assert.equal(typeof cdnMod.generateBatchFallbackCss, 'function');
    assert.equal(typeof cdnMod.resolveFallbackProfiles, 'function');

    const buf = toPureArrayBuffer(fs.readFileSync(LIBERATION_SANS));
    const parsed = cdnMod.analyzeFontBuffer(buf);
    const out = cdnMod.generateFallbackCss(parsed, {
      fontFamily: 'CDN Sans',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
    });
    assert.equal(out.fallbackCalculations.length, 3);
    assert.equal(out.calculation.audit.rating, 'good');
    assert.match(out.css, /size-adjust:/);

    // Verify standalone CLS benchmark harness exists and has zero external script/stylesheet links
    const benchPath = path.join(rootDir, 'examples/cls-benchmark.html');
    assert.ok(fs.existsSync(benchPath), 'Expected examples/cls-benchmark.html');
    const benchHtml = fs.readFileSync(benchPath, 'utf8');
    assert.match(benchHtml, /PerformanceObserver/);
    assert.match(benchHtml, /layout-shift/);
    assert.match(benchHtml, /size-adjust/);
    assert.doesNotMatch(benchHtml, /<script[^>]+src=/i);
    assert.doesNotMatch(benchHtml, /<link[^>]+rel=["']stylesheet["']/i);
  });
});

describe('Tipo v1.3 — PostCSS plugin (@roier/tipo/postcss) & Astro integration', () => {
  function runPostcssMock(plugin, { cssText = '@tipo-fonts;\nbody { margin: 0; }', from = '/app/src/styles/global.css' } = {}) {
    const atRules = [];
    if (/@tipo-fonts\s*;/.test(cssText)) {
      atRules.push({
        name: 'tipo-fonts',
        params: '',
        source: { input: { from } },
        replacedWith: null,
        removed: false,
        replaceWith(node) {
          this.replacedWith = node;
        },
        remove() {
          this.removed = true;
        },
      });
    }
    if (/@custom-tipo\s*;/.test(cssText)) {
      atRules.push({
        name: 'custom-tipo',
        params: '',
        source: { input: { from } },
        replacedWith: null,
        removed: false,
        replaceWith(node) {
          this.replacedWith = node;
        },
        remove() {
          this.removed = true;
        },
      });
    }

    const prepended = [];
    const root = {
      walkAtRules(name, callback) {
        const expected = typeof name === 'string' ? name : null;
        for (const rule of atRules) {
          if (expected === null || rule.name === expected) {
            callback(rule);
          }
        }
      },
      prepend(node) {
        prepended.push(node);
      },
    };

    const result = {
      opts: { from },
      messages: [],
    };

    plugin.Once(root, {
      postcss: {
        parse(css, opts) {
          return { type: 'root', css, opts };
        },
      },
      result,
    });

    return { atRules, prepended, messages: result.messages };
  }

  it('expands @tipo-fonts; with multi-OS fallbacks, batch family grouping, and watch dependencies', () => {
    assert.equal(tipoPostcssDefault, tipoPostcss);
    assert.equal(tipoPostcss.postcss, true);

    const plugin = tipoPostcss({
      fontsDir: LIBERATION_DIR,
      publicBase: '/fonts',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
      format: 'tailwind',
    });
    assert.equal(plugin.postcssPlugin, 'postcss-tipo');

    const { atRules, messages } = runPostcssMock(plugin);
    assert.equal(atRules.length, 1);
    assert.ok(atRules[0].replacedWith !== null);

    const generatedCss = atRules[0].replacedWith.css;
    assert.match(generatedCss, /Batch Zero-CLS Stylesheet/);
    assert.match(generatedCss, /font-family:\s*'Liberation Sans';/);
    assert.match(generatedCss, /font-family:\s*'Liberation Sans Fallback \(SF Pro\)';/);
    assert.match(generatedCss, /@theme\s*\{/);
    assert.match(generatedCss, /--font-liberation-sans:/);

    const dirDeps = messages.filter((m) => m.type === 'dir-dependency');
    const fileDeps = messages.filter((m) => m.type === 'dependency');
    assert.equal(dirDeps.length, 1);
    assert.equal(dirDeps[0].dir, LIBERATION_DIR);
    assert.ok(fileDeps.length >= 12);

    // No-op when stylesheet has no @tipo-fonts; and inject is false
    const noOp = runPostcssMock(plugin, { cssText: 'body { color: red; }' });
    assert.equal(noOp.atRules.length, 0);
    assert.equal(noOp.prepended.length, 0);
    assert.equal(noOp.messages.length, 0);
  });

  it('supports inject: true, custom atRuleName, Vite groupByFamily, and missing file errors', () => {
    const injectPlugin = tipoPostcss({
      fonts: [
        {
          path: LIBERATION_SERIF,
          fontFamily: 'Editorial Serif',
          fallback: 'Georgia',
          src: '/fonts/editorial.ttf',
        },
      ],
      inject: true,
      format: 'css',
    });

    const injected = runPostcssMock(injectPlugin, { cssText: 'h1 { font-family: var(--font-editorial-serif); }' });
    assert.equal(injected.prepended.length, 1);
    assert.match(injected.prepended[0].css, /font-family:\s*'Editorial Serif';/);
    assert.match(injected.prepended[0].css, /font-family:\s*'Editorial Serif Fallback';/);
    assert.match(injected.prepended[0].css, /--font-editorial-serif:/);

    const customRulePlugin = tipoPostcss({
      fonts: [LIBERATION_SANS],
      atRuleName: '@custom-tipo',
    });
    const customRun = runPostcssMock(customRulePlugin, { cssText: '@custom-tipo;\n' });
    assert.equal(customRun.atRules.length, 1);
    assert.ok(customRun.atRules[0].replacedWith !== null);
    assert.match(customRun.atRules[0].replacedWith.css, /size-adjust:/);

    // Missing explicit font file throws TipoError('EMPTY_INPUT')
    const missingPlugin = tipoPostcss({
      fonts: ['/nonexistent/path/MissingFont.woff2'],
    });
    assert.throws(
      () => runPostcssMock(missingPlugin),
      (err) => err instanceof TipoError && err.code === 'EMPTY_INPUT',
    );

    // Vite plugin also supports groupByFamily: true cleanly
    const viteGrouped = tipoPlugin({
      fontsDir: LIBERATION_DIR,
      groupByFamily: true,
      format: 'tailwind',
    });
    const viteCss = viteGrouped.load('\0virtual:tipo-fonts.css');
    assert.ok(typeof viteCss === 'string');
    assert.match(viteCss, /Batch Zero-CLS Stylesheet/);
    assert.match(viteCss, /--font-liberation-sans:/);

    // Verify Astro & PostCSS integration guide exists and covers key workflows
    const guidePath = path.join(rootDir, 'guides/astro-postcss.md');
    assert.ok(fs.existsSync(guidePath), 'Expected guides/astro-postcss.md');
    const guide = fs.readFileSync(guidePath, 'utf8');
    assert.match(guide, /tipo\/vite/);
    assert.match(guide, /tipo\/postcss/);
    assert.match(guide, /@tipo-fonts;/);
    assert.match(guide, /lab\.roier\.systems\/tipo/);
  });
});

describe('Tipo v1.4 — SSR preload descriptors, criticalCss & SSR guide', () => {
  it('emits typed preloadLink and comment-free criticalCss on single-font outputs', () => {
    const parsed = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));

    const defaultOut = generateFallbackCss(parsed, {
      fontFamily: 'Brand Sans',
      src: '/fonts/brand-sans.woff2',
      fontFormat: 'woff2',
      fallback: ['SF Pro', 'Arial'],
      format: 'tailwind',
    });

    assert.deepEqual(defaultOut.preloadLink, {
      rel: 'preload',
      href: '/fonts/brand-sans.woff2',
      as: 'font',
      type: 'font/woff2',
      crossOrigin: 'anonymous',
    });
    assert.equal(
      defaultOut.preloadHtml,
      '<link rel="preload" href="/fonts/brand-sans.woff2" as="font" type="font/woff2" crossorigin="anonymous">',
    );

    // criticalCss contains primary + fallback @font-face rules, with zero comments or @theme/:root blocks
    assert.match(defaultOut.criticalCss, /font-family:\s*'Brand Sans';/);
    assert.match(defaultOut.criticalCss, /font-family:\s*'Brand Sans Fallback \(SF Pro\)';/);
    assert.match(defaultOut.criticalCss, /font-family:\s*'Brand Sans Fallback \(Arial\)';/);
    assert.doesNotMatch(defaultOut.criticalCss, /\/\*/);
    assert.doesNotMatch(defaultOut.criticalCss, /@theme/);
    assert.doesNotMatch(defaultOut.criticalCss, /:root/);

    // crossOrigin: false omits crossOrigin from preloadLink and crossorigin from preloadHtml
    const noCorsOut = generateFallbackCss(parsed, {
      src: '/fonts/brand-sans.ttf',
      crossOrigin: false,
    });
    assert.deepEqual(noCorsOut.preloadLink, {
      rel: 'preload',
      href: '/fonts/brand-sans.ttf',
      as: 'font',
      type: 'font/ttf',
    });
    assert.equal('crossOrigin' in noCorsOut.preloadLink, false);
    assert.doesNotMatch(noCorsOut.preloadHtml, /crossorigin/);
  });

  it('emits deduplicated preloadLinks, criticalCss, and valid SSR guide coverage in batch & CLI --json mode', () => {
    const sansReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const sansBold = analyzeFontBuffer(fs.readFileSync(path.join(LIBERATION_DIR, 'LiberationSans-Bold.ttf')));
    const serifReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SERIF));

    const batch = generateBatchFallbackCss(
      [
        { font: sansReg, src: '/fonts/sans-400.ttf', fileName: 'sans-400.ttf' },
        // Duplicate src should deduplicate in batch.preloadLinks
        { font: sansReg, src: '/fonts/sans-400.ttf', fileName: 'sans-400-dup.ttf', fontWeight: 500 },
        { font: sansBold, src: '/fonts/sans-700.ttf', fileName: 'sans-700.ttf' },
        { font: serifReg, src: '/fonts/serif-400.ttf', fileName: 'serif-400.ttf', fallback: 'Georgia' },
      ],
      { format: 'tailwind', crossOrigin: 'anonymous' },
    );

    assert.equal(batch.preloadLinks.length, 3);
    assert.deepEqual(
      batch.preloadLinks.map((l) => l.href),
      ['/fonts/sans-400.ttf', '/fonts/sans-700.ttf', '/fonts/serif-400.ttf'],
    );
    assert.ok(batch.preloadLinks.every((l) => l.rel === 'preload' && l.as === 'font' && l.crossOrigin === 'anonymous'));
    assert.equal(batch.families[0].variants[0].preloadLink.href, '/fonts/sans-400.ttf');

    assert.match(batch.criticalCss, /font-family:\s*'Liberation Sans';/);
    assert.match(batch.criticalCss, /font-family:\s*'Liberation Serif';/);
    assert.match(batch.criticalCss, /font-family:\s*'Liberation Sans Fallback';/);
    assert.match(batch.criticalCss, /font-family:\s*'Liberation Serif Fallback';/);
    assert.doesNotMatch(batch.criticalCss, /\/\*/);
    assert.doesNotMatch(batch.criticalCss, /@theme/);
    assert.doesNotMatch(batch.criticalCss, /:root/);

    // Verify CLI --json emits criticalCss and preloadLinks
    const cliBatchJson = JSON.parse(
      execFileSync(
        process.execPath,
        [cliPath, path.join(LIBERATION_DIR, 'LiberationSans-*.ttf'), '--json'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(cliBatchJson.preloadLinks.length, 4);
    assert.equal(typeof cliBatchJson.criticalCss, 'string');
    assert.doesNotMatch(cliBatchJson.criticalCss, /\/\*/);
    assert.doesNotMatch(cliBatchJson.criticalCss, /:root/);

    // Verify guides/ssr-frameworks.md exists and covers Next.js, Remix, Shopify Hydrogen, and preload hygiene
    const ssrGuidePath = path.join(rootDir, 'guides/ssr-frameworks.md');
    assert.ok(fs.existsSync(ssrGuidePath), 'Expected guides/ssr-frameworks.md');
    const ssrGuide = fs.readFileSync(ssrGuidePath, 'utf8');
    assert.match(ssrGuide, /Next\.js/);
    assert.match(ssrGuide, /Remix/);
    assert.match(ssrGuide, /Shopify Hydrogen/);
    assert.match(ssrGuide, /crossorigin="anonymous"|crossOrigin/);
    assert.match(ssrGuide, /criticalCss/);
    assert.match(ssrGuide, /preloadLinks/);
    assert.match(ssrGuide, /lab\.roier\.systems\/tipo/);
  });

  it('provides Google Fonts migration guide and supports unicodeRange subsets in batch mode', () => {
    const migrationPath = path.join(rootDir, 'examples/google-fonts-migration.md');
    assert.ok(fs.existsSync(migrationPath), 'Expected examples/google-fonts-migration.md');
    const migrationDoc = fs.readFileSync(migrationPath, 'utf8');
    assert.match(migrationDoc, /fonts\.googleapis\.com/);
    assert.match(migrationDoc, /--preload-out/);
    assert.match(migrationDoc, /unicodeRange/);
    assert.match(migrationDoc, /layout-shift/);
    assert.match(migrationDoc, /lab\.roier\.systems\/tipo/);
    assert.match(migrationDoc, /blog\.roier\.systems\/tipo-zero-cls-self-hosted-fonts/);

    const sansReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const subsetBatch = generateBatchFallbackCss(
      [
        {
          font: sansReg,
          src: '/fonts/sans-latin.ttf',
          unicodeRange: 'U+0000-00FF',
        },
        {
          font: sansReg,
          src: '/fonts/sans-latin-ext.ttf',
          unicodeRange: 'U+0100-02AF',
        },
      ],
      { fallback: ['SF Pro', 'Segoe UI', 'Arial'] },
    );

    assert.equal(subsetBatch.families.length, 1);
    assert.equal(subsetBatch.families[0].variants.length, 2);
    assert.match(subsetBatch.css, /unicode-range: U\+0000-00FF;/);
    assert.match(subsetBatch.css, /unicode-range: U\+0100-02AF;/);
  });
});

describe('Tipo v1.5 — 3-step install snippet generator, CLI --install & guide', () => {
  it('generates 3-step install snippets across html, tailwind, vite, nextjs, and shopify targets', () => {
    assert.deepEqual(INSTALL_TARGETS, ['html', 'tailwind', 'vite', 'nextjs', 'shopify']);
    const sansReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const generated = generateFallbackCss(sansReg, {
      fontFamily: 'Brand Sans',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
      src: '/fonts/brand-sans.ttf',
    });

    for (const target of INSTALL_TARGETS) {
      const guide = generateInstallSnippets(generated, { target });
      assert.equal(guide.target, target);
      assert.equal(guide.fontFamily, 'Brand Sans');
      assert.equal(guide.slug, 'brand-sans');
      assert.equal(guide.cssVariable, '--font-brand-sans');
      assert.equal(guide.steps.length, 3);
      assert.equal(guide.steps[0].step, 1);
      assert.equal(guide.steps[1].step, 2);
      assert.equal(guide.steps[2].step, 3);
      const expectedDir = target === 'shopify' ? 'assets' : 'public/fonts';
      assert.match(guide.steps[0].code, new RegExp(`${expectedDir}/brand-sans\\.ttf`));
      assert.match(guide.clsVerifySnippet, /PerformanceObserver/);
      assert.match(guide.clsVerifySnippet, /layout-shift/);
    }

    const htmlGuide = generateInstallSnippets(generated, { target: 'html' });
    assert.match(htmlGuide.steps[1].code, /<link rel="preload"/);
    assert.match(htmlGuide.steps[1].secondaryCode ?? '', /size-adjust:/);
    assert.match(htmlGuide.steps[2].code, /var\(--font-brand-sans\)/);

    const tailwindGuide = generateInstallSnippets(generated, { target: 'tailwind' });
    assert.match(tailwindGuide.steps[1].secondaryCode ?? '', /@theme \{/);
    assert.match(tailwindGuide.steps[1].secondaryCode ?? '', /--font-brand-sans:/);
    assert.match(tailwindGuide.steps[2].code, /font-brand-sans/);

    const viteGuide = generateInstallSnippets(generated, { target: 'vite' });
    assert.match(viteGuide.steps[1].code, /tipoPlugin/);
    assert.match(viteGuide.steps[1].secondaryCode ?? '', /virtual:tipo-fonts\.css/);

    const nextGuide = generateInstallSnippets(generated, { target: 'nextjs' });
    assert.match(nextGuide.steps[1].code, /fontManifest\.preloadLinks/);
    assert.match(nextGuide.steps[1].code, /fontManifest\.criticalCss/);
    assert.match(nextGuide.steps[2].code, /immutable/);

    // Works directly from ParsedFontMetrics and GeneratedBatchFallbackOutput too
    const fromParsed = generateInstallSnippets(sansReg, { target: 'html' });
    assert.equal(fromParsed.fontFamily, 'Liberation Sans');

    const batch = generateBatchFallbackCss([
      { font: sansReg, src: '/fonts/lib-sans.ttf', fileName: 'lib-sans.ttf' },
    ]);
    const fromBatch = generateInstallSnippets(batch, { target: 'nextjs' });
    assert.equal(fromBatch.fontFamily, 'Liberation Sans');
    assert.match(fromBatch.steps[0].code, /lib-sans\.ttf/);

    assert.throws(
      () => generateInstallSnippets(generated, { target: /** @type {any} */ ('astro-bad') }),
      (err) => err instanceof TipoError && err.code === 'INVALID_OPTION',
    );
  });

  it('supports CLI --install <target> (text & --json) and ships guides/install-in-your-site.md', () => {
    const cliText = execFileSync(
      process.execPath,
      [cliPath, LIBERATION_SANS, '--name', 'Brand Sans', '--install', 'tailwind'],
      { encoding: 'utf8' },
    );
    assert.match(cliText, /Tipo 3-Step Install \(Brand Sans -> tailwind\)/);
    assert.match(cliText, /Step 1:/);
    assert.match(cliText, /Step 2:/);
    assert.match(cliText, /Step 3:/);
    assert.match(cliText, /@theme \{/);

    const cliJson = JSON.parse(
      execFileSync(
        process.execPath,
        [cliPath, LIBERATION_SANS, '--name', 'Brand Sans', '--install', 'vite', '--json'],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(cliJson.install.target, 'vite');
    assert.equal(cliJson.install.steps.length, 3);
    assert.match(cliJson.install.steps[1].code, /tipoPlugin/);

    const guidePath = path.join(rootDir, 'guides/install-in-your-site.md');
    assert.ok(fs.existsSync(guidePath), 'Expected guides/install-in-your-site.md');
    const guideDoc = fs.readFileSync(guidePath, 'utf8');
    assert.match(guideDoc, /Plain HTML/);
    assert.match(guideDoc, /Tailwind CSS v4/);
    assert.match(guideDoc, /Vite/);
    assert.match(guideDoc, /Next\.js/);
    assert.match(guideDoc, /PerformanceObserver/);
    assert.match(guideDoc, /lab\.roier\.systems\/tipo/);
    assert.match(guideDoc, /blog\.roier\.systems\/tipo-zero-cls-self-hosted-fonts/);
  });
});

describe('Tipo v1.6 — Shopify Liquid theme snippet generator, CLI --liquid-out & guide', () => {
  it('generates Liquid snippets with asset_url, primary-only preloads, and Dawn themeVariables', () => {
    const sansReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const sansBold = analyzeFontBuffer(
      fs.readFileSync(path.join(LIBERATION_DIR, 'LiberationSans-Bold.ttf')),
    );
    const sansItalic = analyzeFontBuffer(
      fs.readFileSync(path.join(LIBERATION_DIR, 'LiberationSans-Italic.ttf')),
    );
    const serifReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SERIF));

    // 1. Single-font ParsedFontMetrics input
    const singleLiquid = generateShopifyLiquidSnippet(sansReg, {
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
    });
    assert.match(singleLiquid.snippet, /\{%- comment -%\}/);
    assert.match(
      singleLiquid.preloadLiquid,
      /<link rel="preload" href="\{\{ 'liberation-sans\.ttf' \| asset_url \}\}" as="font" type="font\/ttf" crossorigin="anonymous">/,
    );
    assert.match(
      singleLiquid.styleBlock,
      /src: url\('\{\{ "liberation-sans\.ttf" \| asset_url \}\}'\) format\('truetype'\);/,
    );
    assert.match(singleLiquid.styleBlock, /size-adjust:/);
    assert.match(singleLiquid.styleBlock, /--font-liberation-sans:/);

    // 2. Batch multi-family + multi-variant with preloadPrimaryOnly: true (default) & themeVariables
    const batch = generateBatchFallbackCss(
      [
        { font: sansReg, fileName: 'LiberationSans-Regular.ttf' },
        { font: sansBold, fileName: 'LiberationSans-Bold.ttf' },
        { font: sansItalic, fileName: 'LiberationSans-Italic.ttf' },
        { font: serifReg, fileName: 'LiberationSerif-Regular.ttf' },
      ],
      { fallback: ['SF Pro', 'Segoe UI', 'Arial'] },
    );

    const primaryOnly = generateShopifyLiquidSnippet(batch, {
      themeVariables: {
        body: '--font-body-family',
        heading: '--font-heading-family',
      },
    });
    assert.deepEqual(primaryOnly.assetFiles, [
      'LiberationSans-Regular.ttf',
      'LiberationSans-Bold.ttf',
      'LiberationSans-Italic.ttf',
      'LiberationSerif-Regular.ttf',
    ]);
    assert.deepEqual(primaryOnly.preloadAssets, [
      'LiberationSans-Regular.ttf',
      'LiberationSerif-Regular.ttf',
    ]);
    assert.match(
      primaryOnly.styleBlock,
      /--font-body-family: var\(--font-liberation-sans\);/,
    );
    assert.match(
      primaryOnly.styleBlock,
      /--font-heading-family: var\(--font-liberation-serif\);/,
    );
    assert.equal(primaryOnly.fontVariables['--font-body-family'], 'var(--font-liberation-sans)');
    assert.equal(
      primaryOnly.fontVariables['--font-heading-family'],
      'var(--font-liberation-serif)',
    );

    // 3. preloadPrimaryOnly: false + includeComments: false + useAssetUrl: false
    const allPreloadsRaw = generateShopifyLiquidSnippet(batch, {
      preloadPrimaryOnly: false,
      includeComments: false,
      useAssetUrl: false,
    });
    assert.equal(allPreloadsRaw.preloadAssets.length, 4);
    assert.doesNotMatch(allPreloadsRaw.snippet, /\{%- comment -%\}/);
    assert.doesNotMatch(allPreloadsRaw.snippet, /asset_url/);
    assert.match(allPreloadsRaw.preloadLiquid, /href="\/fonts\/LiberationSans-Bold\.ttf"/);

    // 4. Remote https:// URLs are preserved even when useAssetUrl is true
    const remoteSingle = generateFallbackCss(sansReg, {
      fontFamily: 'Remote Sans',
      src: 'https://cdn.example.com/fonts/remote-sans.woff2',
    });
    const remoteLiquid = generateShopifyLiquidSnippet(remoteSingle);
    assert.match(
      remoteLiquid.preloadLiquid,
      /href="https:\/\/cdn\.example\.com\/fonts\/remote-sans\.woff2"/,
    );
    assert.doesNotMatch(remoteLiquid.snippet, /asset_url/);
  });

  it('supports CLI --liquid-out, --install shopify, CDN export, and guides/shopify-liquid.md', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tipo-shopify-test-'));
    try {
      const liquidOut = path.join(tmpDir, 'snippets/tipo-fonts.liquid');
      execFileSync(
        process.execPath,
        [
          cliPath,
          '--dir',
          LIBERATION_DIR,
          '--fallback',
          'SF Pro,Segoe UI,Arial',
          '--liquid-out',
          liquidOut,
        ],
        { encoding: 'utf8' },
      );

      assert.ok(fs.existsSync(liquidOut), 'Expected snippets/tipo-fonts.liquid on disk');
      const liquidContent = fs.readFileSync(liquidOut, 'utf8');
      assert.match(liquidContent, /<link rel="preload" href="\{\{ 'LiberationSans-Regular\.ttf' \| asset_url \}\}"/);
      assert.match(liquidContent, /src: url\('\{\{ "LiberationSans-Regular\.ttf" \| asset_url \}\}'\)/);
      assert.match(liquidContent, /--font-liberation-sans:/);

      const cliInstallText = execFileSync(
        process.execPath,
        [cliPath, LIBERATION_SANS, '--name', 'Brand Sans', '--install', 'shopify'],
        { encoding: 'utf8' },
      );
      assert.match(cliInstallText, /Tipo 3-Step Install \(Brand Sans -> shopify\)/);
      assert.match(cliInstallText, /\{% render 'tipo-fonts' %\}/);
      assert.match(cliInstallText, /--font-body-family/);

      // Verify CDN bundle exports generateShopifyLiquidSnippet
      const cdnModule = await import('../dist/tipo.min.js');
      assert.equal(typeof cdnModule.generateShopifyLiquidSnippet, 'function');

      // Verify guide
      const shopifyGuidePath = path.join(rootDir, 'guides/shopify-liquid.md');
      assert.ok(fs.existsSync(shopifyGuidePath), 'Expected guides/shopify-liquid.md');
      const guideDoc = fs.readFileSync(shopifyGuidePath, 'utf8');
      assert.match(guideDoc, /asset_url/);
      assert.match(guideDoc, /\{% render 'tipo-fonts' %\}/);
      assert.match(guideDoc, /lab\.roier\.systems\/tipo/);
      assert.match(guideDoc, /blog\.roier\.systems\/tipo-zero-cls-self-hosted-fonts/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Tipo v1.7 — CLI & programmatic CLS budget gate (--check, --max-cls, --min-rating)', () => {
  it('evaluates and asserts CLS budget thresholds across single, cascade, and batch inputs', () => {
    const sansReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_SANS));
    const sansBold = analyzeFontBuffer(
      fs.readFileSync(path.join(LIBERATION_DIR, 'LiberationSans-Bold.ttf')),
    );
    const monoReg = analyzeFontBuffer(fs.readFileSync(LIBERATION_MONO));

    // 1. Liberation Sans -> Arial passes strict defaults and 'excellent' rating
    const goodSingle = generateFallbackCss(sansReg, { fallback: 'Arial' });
    const goodReport = evaluateClsBudget(goodSingle, { maxCls: 0.5, minRating: 'excellent' });
    assert.equal(goodReport.passed, true);
    assert.equal(goodReport.summary.totalChecks, 1);
    assert.equal(goodReport.summary.passedChecks, 1);
    assert.equal(goodReport.summary.failedChecks, 0);
    assert.equal(goodReport.summary.worstRating, 'excellent');
    assert.equal(assertClsBudget(goodSingle, { maxCls: 0.5, minRating: 'excellent' }).passed, true);

    // 2. Also accepts ParsedFontMetrics and FallbackCalculationResult directly
    assert.equal(evaluateClsBudget(sansReg).passed, true);
    const sansCalc = calculateFallbackMetrics(sansReg, 'Arial');
    assert.equal(evaluateClsBudget(sansCalc, { maxCls: 0.1, minRating: 'excellent' }).passed, true);

    // 3. Mismatched monospace font -> SF Pro fails maxCls, minRating, and maxSizeAdjustSpreadPercent
    const badSingle = generateFallbackCss(monoReg, { fallback: 'SF Pro' });
    const badReport = evaluateClsBudget(badSingle, {
      maxCls: 2.0,
      minRating: 'good',
      maxSizeAdjustSpreadPercent: 25,
    });
    assert.equal(badReport.passed, false);
    assert.equal(badReport.summary.failedChecks, 1);
    assert.equal(badReport.failures.length, 1);
    assert.deepEqual(
      badReport.failures[0].violations.map((v) => v.code),
      ['MAX_CLS_EXCEEDED', 'MIN_RATING_NOT_MET', 'MAX_SIZE_ADJUST_SPREAD_EXCEEDED'],
    );
    assert.throws(
      () => assertClsBudget(badSingle),
      (err) => err instanceof TipoError && err.code === 'CLS_BUDGET_EXCEEDED',
    );

    // 4. Batch multi-OS cascade + variant deduplication + includeVariants toggle
    const batch = generateBatchFallbackCss(
      [
        { font: sansReg, fileName: 'LiberationSans-Regular.ttf' },
        { font: sansBold, fileName: 'LiberationSans-Bold.ttf' },
      ],
      { fallback: ['SF Pro', 'Segoe UI', 'Arial'] },
    );
    const withVariants = evaluateClsBudget(batch, { maxCls: 2.0, minRating: 'warn' });
    // 3 cascade fallbacks on Regular + 1 non-duplicate Bold check against primary (SF Pro) = 4
    assert.equal(withVariants.summary.totalChecks, 4);
    assert.equal(withVariants.passed, true);

    const repOnly = evaluateClsBudget(batch, {
      maxCls: 2.0,
      minRating: 'good',
      includeVariants: false,
    });
    assert.equal(repOnly.summary.totalChecks, 3);
    assert.equal(repOnly.passed, true);

    // 5. Validation errors
    assert.throws(
      () => evaluateClsBudget(sansReg, { maxCls: -1 }),
      (err) => err instanceof TipoError && err.code === 'INVALID_OPTION',
    );
    assert.throws(
      () =>
        evaluateClsBudget(sansReg, {
          minRating: /** @type {any} */ ('perfect'),
        }),
      (err) => err instanceof TipoError && err.code === 'INVALID_OPTION',
    );
    assert.throws(
      () =>
        evaluateClsBudget({
          format: 'css',
          totalFonts: 0,
          families: [],
          css: '',
          criticalCss: '',
          preloadHtml: '',
          preloadLinks: [],
        }),
      (err) => err instanceof TipoError && err.code === 'EMPTY_INPUT',
    );

    assert.deepEqual(AUDIT_RATINGS, ['excellent', 'good', 'warn']);
    assert.equal(DEFAULT_CLS_BUDGET.maxCls, 2.5);
    assert.equal(DEFAULT_CLS_BUDGET.minRating, 'good');
  });

  it('enforces CLI --check, --max-cls, --min-rating exit codes, JSON budget, CDN & CI workflow', async () => {
    // 1. Passing CLI --check + --max-cls + --min-rating
    const passJson = JSON.parse(
      execFileSync(
        process.execPath,
        [
          cliPath,
          LIBERATION_SANS,
          '--fallback',
          'Arial',
          '--check',
          '--max-cls',
          '0.5%',
          '--min-rating',
          'excellent',
          '--json',
        ],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(passJson.budget.passed, true);
    assert.equal(passJson.budget.thresholds.maxCls, 0.5);
    assert.equal(passJson.budget.thresholds.minRating, 'excellent');

    // 2. Failing CLI --max-cls (implicitly enables --check) exits non-zero and prints JSON + stderr summary
    let failedExitCode = 0;
    let failedStdout = '';
    let failedStderr = '';
    try {
      execFileSync(
        process.execPath,
        [
          cliPath,
          LIBERATION_MONO,
          '--fallback',
          'SF Pro',
          '--max-cls',
          '1.0',
          '--min-rating',
          'good',
          '--json',
        ],
        { encoding: 'utf8' },
      );
    } catch (err) {
      const e = /** @type {{ status?: number; stdout?: string; stderr?: string }} */ (err);
      failedExitCode = e.status ?? 0;
      failedStdout = e.stdout ?? '';
      failedStderr = e.stderr ?? '';
    }
    assert.equal(failedExitCode, 1);
    const failJson = JSON.parse(failedStdout);
    assert.equal(failJson.budget.passed, false);
    assert.equal(failJson.budget.summary.failedChecks, 1);
    assert.match(failedStderr, /CLS Budget Gate FAILED/);

    // 3. Batch --dir failure exits 1 with human-readable report on stderr
    let batchFailCode = 0;
    let batchFailStderr = '';
    try {
      execFileSync(
        process.execPath,
        [cliPath, '--dir', LIBERATION_DIR, '--fallback', 'SF Pro', '--check', '--max-cls', '2.0'],
        { encoding: 'utf8' },
      );
    } catch (err) {
      const e = /** @type {{ status?: number; stderr?: string }} */ (err);
      batchFailCode = e.status ?? 0;
      batchFailStderr = e.stderr ?? '';
    }
    assert.equal(batchFailCode, 1);
    assert.match(batchFailStderr, /CLS Budget Gate: FAILED/);
    assert.match(batchFailStderr, /\[FAIL\]/);

    // 4. Invalid --max-cls / --min-rating exits 1 cleanly
    assert.throws(() =>
      execFileSync(process.execPath, [cliPath, LIBERATION_SANS, '--max-cls', '-2'], {
        stdio: 'pipe',
      }),
    );
    assert.throws(() =>
      execFileSync(process.execPath, [cliPath, LIBERATION_SANS, '--min-rating', 'nope'], {
        stdio: 'pipe',
      }),
    );

    // 5. CDN bundle exports budget API
    const cdnModule = await import('../dist/tipo.min.js');
    assert.equal(typeof cdnModule.evaluateClsBudget, 'function');
    assert.equal(typeof cdnModule.assertClsBudget, 'function');
    assert.deepEqual(cdnModule.DEFAULT_CLS_BUDGET, { maxCls: 2.5, minRating: 'good' });

    // 6. GitHub Action workflow example & CI guide exist with live links
    const workflowPath = path.join(rootDir, 'examples/github-action-cls-budget.yml');
    assert.ok(fs.existsSync(workflowPath), 'Expected examples/github-action-cls-budget.yml');
    const workflowYml = fs.readFileSync(workflowPath, 'utf8');
    assert.match(workflowYml, /workflow_call:/);
    assert.match(workflowYml, /--check/);
    assert.match(workflowYml, /--max-cls/);
    assert.match(workflowYml, /--min-rating/);
    assert.match(workflowYml, /lab\.roier\.systems\/tipo/);
    assert.match(workflowYml, /blog\.roier\.systems\/tipo-zero-cls-self-hosted-fonts/);

    const ciGuidePath = path.join(rootDir, 'guides/ci-cls-budget.md');
    assert.ok(fs.existsSync(ciGuidePath), 'Expected guides/ci-cls-budget.md');
    const ciGuide = fs.readFileSync(ciGuidePath, 'utf8');
    assert.match(ciGuide, /evaluateClsBudget/);
    assert.match(ciGuide, /assertClsBudget/);
    assert.match(ciGuide, /lab\.roier\.systems\/tipo/);
    assert.match(ciGuide, /blog\.roier\.systems\/tipo-zero-cls-self-hosted-fonts/);
  });
});
