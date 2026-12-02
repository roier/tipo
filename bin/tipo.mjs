#!/usr/bin/env node
// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  analyzeFontBuffer,
  CHARSET_PRESETS,
  FALLBACK_FONT_NAMES,
  generateFallbackCss,
  OUTPUT_FORMATS,
  TipoError,
} from '../dist/index.mjs';

const VERSION = '1.1.0';

const HELP_TEXT = `
Tipo v${VERSION} — Zero-CLS Self-Hosted Font Fallback CSS Generator
https://lab.roier.systems/tipo

Usage:
  tipo <font-file> [options]

Supported formats:
  .ttf, .otf, .woff, .woff2 (static & variable fonts with OpenType fvar)

Options:
  -f, --fallback <name>    System fallback font (default: auto-recommended)
                           Choices: ${FALLBACK_FONT_NAMES.join(', ')}
  -n, --name <family>      Override primary font-family name
  -s, --src <url>          Font URL for @font-face src and <link rel="preload">
  -c, --charset <preset>   Character frequency weighting preset (default: en-es)
                           Choices: ${CHARSET_PRESETS.join(' | ')}
      --format <type>      Output syntax format (default: css)
                           Choices: ${OUTPUT_FORMATS.join(' | ')}
      --weight <value>     Override CSS font-weight (default: fvar wght range or parsed weight)
      --style <value>      Override CSS font-style (normal | italic | oblique)
      --display <value>    CSS font-display (default: swap)
      --no-comments        Omit explanatory comments from generated CSS
  -o, --out <file>         Write output (CSS, tokens, or JSON) to a file
      --json               Output structured JSON (metrics, axes, overrides, CLS, CSS)
  -v, --version            Print version
  -h, --help               Show this help message

Examples:
  npx github:roier/tipo ./fonts/BrandSans.woff2 --fallback Arial --name "Brand Sans" --src "/fonts/brand-sans.woff2"
  npx github:roier/tipo ./fonts/BrandVariable.woff2 --format tailwind --charset latin-ext
  npx github:roier/tipo ./fonts/Editorial.otf --format panda --out ./styles/fonts.ts
  npx github:roier/tipo ./fonts/Display.ttf --charset cjk --json
`.trimStart();

/**
 * @param {string} message
 * @param {number} [code]
 * @returns {never}
 */
function fail(message, code = 1) {
  process.stderr.write(`tipo: ${message}\n`);
  process.exit(code);
}

/** @type {ReturnType<typeof parseArgs>} */
let parsedArgs;
try {
  parsedArgs = parseArgs({
    allowPositionals: true,
    options: {
      fallback: { type: 'string', short: 'f' },
      name: { type: 'string', short: 'n' },
      src: { type: 'string', short: 's' },
      charset: { type: 'string', short: 'c' },
      format: { type: 'string' },
      weight: { type: 'string' },
      style: { type: 'string' },
      display: { type: 'string' },
      out: { type: 'string', short: 'o' },
      json: { type: 'boolean', default: false },
      comments: { type: 'boolean', default: true },
      'no-comments': { type: 'boolean', default: false },
      version: { type: 'boolean', short: 'v', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
} catch (err) {
  fail(`${err instanceof Error ? err.message : String(err)}\nRun "tipo --help" for usage.`);
}

const { values, positionals } = parsedArgs;

if (values.help) {
  process.stdout.write(HELP_TEXT);
  process.exit(0);
}

if (values.version) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

const fontPath = positionals[0];
if (!fontPath) {
  process.stderr.write(HELP_TEXT);
  process.exit(1);
}

const resolvedPath = path.resolve(process.cwd(), fontPath);
if (!fs.existsSync(resolvedPath)) {
  fail(`Font file not found: ${resolvedPath}`);
}

/** @type {Buffer} */
let rawBuffer;
try {
  rawBuffer = fs.readFileSync(resolvedPath);
} catch (err) {
  fail(`Unable to read "${resolvedPath}": ${err instanceof Error ? err.message : String(err)}`);
}

/** @typedef {import('../dist/index.mjs').CharsetPreset} CharsetPreset */
/** @typedef {import('../dist/index.mjs').OutputFormat} OutputFormat */
/** @typedef {import('../dist/index.mjs').FontStyle} FontStyle */
/** @typedef {'swap' | 'optional' | 'fallback' | 'block' | 'auto'} FontDisplay */

try {
  /** @type {CharsetPreset | undefined} */
  let charset;
  if (typeof values.charset === 'string') {
    if (
      values.charset !== 'en-es' &&
      values.charset !== 'latin-ext' &&
      values.charset !== 'cjk'
    ) {
      fail(
        `Invalid --charset "${values.charset}". Expected: ${CHARSET_PRESETS.join(', ')}.`,
      );
    }
    charset = values.charset;
  }

  /** @type {OutputFormat | undefined} */
  let format;
  if (typeof values.format === 'string') {
    if (
      values.format !== 'css' &&
      values.format !== 'tailwind' &&
      values.format !== 'panda'
    ) {
      fail(`Invalid --format "${values.format}". Expected: ${OUTPUT_FORMATS.join(', ')}.`);
    }
    format = values.format;
  }

  /** @type {FontStyle | undefined} */
  let fontStyle;
  if (typeof values.style === 'string') {
    if (
      values.style !== 'normal' &&
      values.style !== 'italic' &&
      values.style !== 'oblique'
    ) {
      fail(`Invalid --style "${values.style}". Expected: normal, italic, or oblique.`);
    }
    fontStyle = values.style;
  }

  /** @type {FontDisplay | undefined} */
  let fontDisplay;
  if (typeof values.display === 'string') {
    if (
      values.display !== 'swap' &&
      values.display !== 'optional' &&
      values.display !== 'fallback' &&
      values.display !== 'block' &&
      values.display !== 'auto'
    ) {
      fail(
        `Invalid --display "${values.display}". Expected: swap, optional, fallback, block, or auto.`,
      );
    }
    fontDisplay = values.display;
  }

  const font = analyzeFontBuffer(rawBuffer, { charset });

  const defaultSrc =
    typeof values.src === 'string' ? values.src : `/fonts/${path.basename(resolvedPath)}`;
  const includeComments = values['no-comments'] ? false : Boolean(values.comments);

  const output = generateFallbackCss(font, {
    fontFamily: typeof values.name === 'string' ? values.name : undefined,
    fallback: typeof values.fallback === 'string' ? values.fallback : undefined,
    src: defaultSrc,
    format,
    fontWeight: typeof values.weight === 'string' ? values.weight : undefined,
    fontStyle,
    fontDisplay,
    includeComments,
  });

  const payload = values.json
    ? `${JSON.stringify(output, null, 2)}\n`
    : `${output.css}\n`;

  const axisSummary =
    font.variable?.isVariable && font.variable.axes.length > 0
      ? ` | Axes: ${font.variable.axes.map((a) => `${a.tag} ${a.minValue}..${a.maxValue}`).join(', ')}`
      : '';

  if (typeof values.out === 'string') {
    const outPath = path.resolve(process.cwd(), values.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, payload, 'utf8');
    const { overrides, fallback, cls } = output.calculation;
    process.stderr.write(
      [
        `Wrote ${values.json ? 'JSON' : output.format.toUpperCase()} to ${outPath}`,
        `Font: ${font.family} (${font.format.toUpperCase()}, UPM ${font.unitsPerEm}, charset ${font.charset}${axisSummary}) -> Fallback: ${fallback.name}`,
        `Overrides: size-adjust ${overrides.sizeAdjustPercent} | ascent ${overrides.ascentOverridePercent} | descent ${overrides.descentOverridePercent} | line-gap ${overrides.lineGapOverridePercent}`,
        `CLS: ${cls.summary}`,
        `Preload: ${output.preloadHtml}`,
        '',
      ].join('\n'),
    );
  } else {
    process.stdout.write(payload);
    if (!values.json && process.stderr.isTTY) {
      const { overrides, fallback, cls } = output.calculation;
      process.stderr.write(
        [
          '',
          `# Tipo Summary: ${font.family} (${font.format.toUpperCase()}, charset ${font.charset}${axisSummary}) -> ${fallback.name}`,
          `# Overrides: size-adjust ${overrides.sizeAdjustPercent}, ascent ${overrides.ascentOverridePercent}, descent ${overrides.descentOverridePercent}, line-gap ${overrides.lineGapOverridePercent}`,
          `# ${cls.summary}`,
          `# Preload: ${output.preloadHtml}`,
          '',
        ].join('\n'),
      );
    }
  }
} catch (err) {
  if (err instanceof TipoError) {
    fail(`[${err.code}] ${err.message}`);
  }
  fail(err instanceof Error ? err.message : String(err));
}
