#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  FALLBACK_FONT_NAMES,
  generateFallbackCss,
  parseFont,
  TipoError,
} from '../dist/index.mjs';

const VERSION = '1.0.0';

const HELP_TEXT = `
Tipo v${VERSION} — Zero-CLS Self-Hosted Font Fallback CSS Generator
https://lab.roier.systems/tipo

Usage:
  tipo <font-file> [options]

Supported formats:
  .ttf, .otf, .woff, .woff2

Options:
  -f, --fallback <name>   System fallback font (default: auto-recommended)
                          Choices: ${FALLBACK_FONT_NAMES.join(', ')}
  -n, --name <family>     Override primary font-family name
  -s, --src <url>         Font URL for @font-face src and <link rel="preload">
      --weight <value>    Override CSS font-weight (default: parsed from font)
      --style <value>     Override CSS font-style (normal | italic | oblique)
      --display <value>   CSS font-display (default: swap)
      --no-comments       Omit explanatory comments from generated CSS
  -o, --out <file>        Write output (CSS or JSON) to a file
      --json              Output structured JSON (metrics, overrides, CLS, CSS)
  -v, --version           Print version
  -h, --help              Show this help message

Examples:
  npx github:roier/tipo ./fonts/BrandSans.woff2 --fallback Arial --name "Brand Sans" --src "/fonts/brand-sans.woff2"
  npx github:roier/tipo ./fonts/Editorial.otf --json
  npx github:roier/tipo ./fonts/Display.ttf --out ./styles/font-fallback.css
`.trimStart();

function fail(message, code = 1) {
  process.stderr.write(`tipo: ${message}\n`);
  process.exit(code);
}

let parsedArgs;
try {
  parsedArgs = parseArgs({
    allowPositionals: true,
    options: {
      fallback: { type: 'string', short: 'f' },
      name: { type: 'string', short: 'n' },
      src: { type: 'string', short: 's' },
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

let rawBuffer;
try {
  rawBuffer = fs.readFileSync(resolvedPath);
} catch (err) {
  fail(`Unable to read "${resolvedPath}": ${err instanceof Error ? err.message : String(err)}`);
}

try {
  const font = parseFont(rawBuffer);

  const allowedStyles = new Set(['normal', 'italic', 'oblique']);
  if (values.style && !allowedStyles.has(values.style)) {
    fail(`Invalid --style "${values.style}". Expected: normal, italic, or oblique.`);
  }

  const allowedDisplays = new Set(['swap', 'optional', 'fallback', 'block', 'auto']);
  if (values.display && !allowedDisplays.has(values.display)) {
    fail(`Invalid --display "${values.display}". Expected: swap, optional, fallback, block, or auto.`);
  }

  const defaultSrc = values.src ?? `/fonts/${path.basename(resolvedPath)}`;
  const includeComments = values['no-comments'] ? false : values.comments;

  const output = generateFallbackCss(font, {
    fontFamily: values.name,
    fallback: values.fallback,
    src: defaultSrc,
    fontWeight: values.weight,
    fontStyle: values.style,
    fontDisplay: values.display,
    includeComments,
  });

  const payload = values.json
    ? `${JSON.stringify(output, null, 2)}\n`
    : `${output.css}\n`;

  if (values.out) {
    const outPath = path.resolve(process.cwd(), values.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, payload, 'utf8');
    const { overrides, fallback, cls } = output.calculation;
    process.stderr.write(
      [
        `Wrote ${values.json ? 'JSON' : 'CSS'} to ${outPath}`,
        `Font: ${font.family} (${font.format.toUpperCase()}, UPM ${font.unitsPerEm}) -> Fallback: ${fallback.name}`,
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
          `# Tipo Summary: ${font.family} (${font.format.toUpperCase()}) -> ${fallback.name}`,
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
