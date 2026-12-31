#!/usr/bin/env node
// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  analyzeFontBuffer,
  AUDIT_RATINGS,
  CHARSET_PRESETS,
  DEFAULT_CLS_BUDGET,
  evaluateClsBudget,
  FALLBACK_FONT_NAMES,
  generateBatchFallbackCss,
  generateFallbackCss,
  generateInstallSnippets,
  generateShopifyLiquidSnippet,
  INSTALL_TARGETS,
  OUTPUT_FORMATS,
  TipoError,
} from '../dist/index.mjs';

const VERSION = '1.7.0';
const SUPPORTED_EXTENSIONS = new Set(['.ttf', '.otf', '.woff', '.woff2']);

const HELP_TEXT = `
Tipo v${VERSION} — Zero-CLS Self-Hosted Font Fallback CSS Generator
https://lab.roier.systems/tipo

Usage:
  tipo <font-file> [options]
  tipo <font-files-or-glob...> [options]
  tipo --dir <fonts-directory> [options]

Supported formats:
  .ttf, .otf, .woff, .woff2 (static & variable fonts with OpenType fvar)

Options:
  -d, --dir <directory>    Scan a directory of font files and group variants by family
  -f, --fallback <list>    System fallback font or comma-separated multi-OS cascade
                           (e.g. 'SF Pro,Segoe UI,Arial' or 'Arial,"Helvetica Neue"')
                           Choices: ${FALLBACK_FONT_NAMES.join(', ')}
  -n, --name <family>      Override primary font-family name
  -s, --src <url>          Font URL for @font-face src and <link rel="preload">
      --public-base <url>  Public URL prefix for batch/dir src derivation (default: /fonts)
  -c, --charset <preset>   Character frequency weighting preset (default: en-es)
                           Choices: ${CHARSET_PRESETS.join(' | ')}
      --format <type>      Output syntax format (default: css)
                           Choices: ${OUTPUT_FORMATS.join(' | ')}
      --weight <value>     Override CSS font-weight (default: fvar wght range or parsed weight)
      --style <value>      Override CSS font-style (normal | italic | oblique)
      --display <value>    CSS font-display (default: swap)
      --no-comments        Omit explanatory comments from generated CSS
  -o, --out <file>         Write output (CSS, tokens, or JSON) to a file
      --preload-out <file> Write HTML <link rel="preload"> manifest to a file
      --liquid-out <file>  Write Shopify Liquid snippet (snippets/tipo-fonts.liquid)
      --install <target>   Print 3-step install snippets (${INSTALL_TARGETS.join(' | ')})
      --check              Fail with exit code 1 if any font exceeds the CLS budget gate
      --max-cls <percent>  Max allowed residual shift % (default: ${DEFAULT_CLS_BUDGET.maxCls}; implies --check)
      --min-rating <level> Min required audit rating: ${AUDIT_RATINGS.join(' | ')} (default: ${DEFAULT_CLS_BUDGET.minRating}; implies --check)
      --json               Output structured JSON (metrics, axes, overrides, audit, CLS, CSS)
  -v, --version            Print version
  -h, --help               Show this help message

Examples:
  npx github:roier/tipo ./fonts/BrandSans.woff2 --fallback "SF Pro,Segoe UI,Arial" --name "Brand Sans"
  npx github:roier/tipo --dir ./public/fonts --out ./styles/fonts.css --preload-out ./styles/preload.html
  npx github:roier/tipo --dir ./public/fonts --check --max-cls 2.0 --min-rating good
  npx github:roier/tipo --dir ./assets --liquid-out ./snippets/tipo-fonts.liquid
  npx github:roier/tipo ./public/fonts/*.woff2 --format tailwind --out ./styles/fonts.css
  npx github:roier/tipo ./fonts/Editorial.otf --format panda --charset latin-ext --json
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

/**
 * @param {string} filePath
 * @returns {boolean}
 */
function isSupportedFontFile(filePath) {
  return SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/**
 * Converts a simple glob filename pattern (* and ?) into a case-insensitive RegExp.
 * @param {string} pattern
 * @returns {RegExp}
 */
function globSegmentToRegex(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regexStr = escaped.replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${regexStr}$`, 'i');
}

/**
 * Collects supported font files from a directory (sorted deterministically).
 * @param {string} dirPath
 * @returns {string[]}
 */
function scanFontDirectory(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  /** @type {string[]} */
  const files = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isFile() && isSupportedFontFile(entry.name)) {
      files.push(full);
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

/**
 * Resolves a positional argument (file path, directory path, or unexpanded glob pattern).
 * @param {string} rawInput
 * @returns {{ files: string[]; expandedMulti: boolean }}
 */
function resolveInputTarget(rawInput) {
  const hasGlob = rawInput.includes('*') || rawInput.includes('?');
  if (hasGlob) {
    const resolvedPattern = path.resolve(process.cwd(), rawInput);
    const dir = path.dirname(resolvedPattern);
    const basePattern = path.basename(resolvedPattern);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      fail(`Directory not found for glob "${rawInput}": ${dir}`);
    }
    const matcher = globSegmentToRegex(basePattern);
    const matched = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && matcher.test(e.name) && isSupportedFontFile(e.name))
      .map((e) => path.join(dir, e.name))
      .sort((a, b) => a.localeCompare(b));
    if (matched.length === 0) {
      fail(`No supported font files matched pattern: ${rawInput}`);
    }
    return { files: matched, expandedMulti: true };
  }

  const resolvedPath = path.resolve(process.cwd(), rawInput);
  if (!fs.existsSync(resolvedPath)) {
    fail(`Font file or directory not found: ${resolvedPath}`);
  }

  const stat = fs.statSync(resolvedPath);
  if (stat.isDirectory()) {
    const scanned = scanFontDirectory(resolvedPath);
    if (scanned.length === 0) {
      fail(`No supported font files (.ttf, .otf, .woff, .woff2) found in directory: ${resolvedPath}`);
    }
    return { files: scanned, expandedMulti: true };
  }

  return { files: [resolvedPath], expandedMulti: false };
}

/**
 * @param {string} outPath
 * @param {string} content
 */
function writeTextFile(outPath, content) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, 'utf8');
}

/** @type {ReturnType<typeof parseArgs>} */
let parsedArgs;
try {
  parsedArgs = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: 'string', short: 'd' },
      fallback: { type: 'string', short: 'f' },
      name: { type: 'string', short: 'n' },
      src: { type: 'string', short: 's' },
      'public-base': { type: 'string' },
      charset: { type: 'string', short: 'c' },
      format: { type: 'string' },
      weight: { type: 'string' },
      style: { type: 'string' },
      display: { type: 'string' },
      out: { type: 'string', short: 'o' },
      'preload-out': { type: 'string' },
      'liquid-out': { type: 'string' },
      install: { type: 'string' },
      check: { type: 'boolean', default: false },
      'max-cls': { type: 'string' },
      'min-rating': { type: 'string' },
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

/** @type {string[]} */
const resolvedFiles = [];
const seenFiles = new Set();
let isBatchMode = false;

if (typeof values.dir === 'string') {
  isBatchMode = true;
  const resolvedDir = path.resolve(process.cwd(), values.dir);
  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    fail(`Font directory not found: ${resolvedDir}`);
  }
  const scanned = scanFontDirectory(resolvedDir);
  if (scanned.length === 0) {
    fail(`No supported font files (.ttf, .otf, .woff, .woff2) found in directory: ${resolvedDir}`);
  }
  for (const file of scanned) {
    if (!seenFiles.has(file)) {
      seenFiles.add(file);
      resolvedFiles.push(file);
    }
  }
}

for (const pos of positionals) {
  const { files, expandedMulti } = resolveInputTarget(pos);
  if (expandedMulti) {
    isBatchMode = true;
  }
  for (const file of files) {
    if (!seenFiles.has(file)) {
      seenFiles.add(file);
      resolvedFiles.push(file);
    }
  }
}

if (resolvedFiles.length === 0) {
  process.stderr.write(HELP_TEXT);
  process.exit(1);
}

if (resolvedFiles.length > 1) {
  isBatchMode = true;
}

/** @typedef {import('../dist/index.mjs').CharsetPreset} CharsetPreset */
/** @typedef {import('../dist/index.mjs').OutputFormat} OutputFormat */
/** @typedef {import('../dist/index.mjs').FontStyle} FontStyle */
/** @typedef {'swap' | 'optional' | 'fallback' | 'block' | 'auto'} FontDisplay */
/** @typedef {import('../dist/index.mjs').BatchFontEntry} BatchFontEntry */
/** @typedef {import('../dist/index.mjs').InstallFrameworkTarget} InstallFrameworkTarget */
/** @typedef {import('../dist/index.mjs').GeneratedInstallGuide} GeneratedInstallGuide */
/** @typedef {import('../dist/index.mjs').FallbackAuditRating} FallbackAuditRating */
/** @typedef {import('../dist/index.mjs').ClsBudgetReport} ClsBudgetReport */

/**
 * Formats a CLS budget gate report for CI / stderr output.
 * @param {ClsBudgetReport} report
 * @returns {string}
 */
function formatBudgetReportText(report) {
  const status = report.passed ? 'PASSED' : 'FAILED';
  const lines = [
    `CLS Budget Gate: ${status} (${report.summary.passedChecks}/${report.summary.totalChecks} checks passed; maxCls <= ${report.thresholds.maxCls.toFixed(2)}%, minRating >= ${report.thresholds.minRating})`,
    `Worst residual shift: ${report.summary.worstAdjustedShiftPercent.toFixed(2)}% | Worst audit rating: ${report.summary.worstRating}`,
  ];
  for (const check of report.checks) {
    const label = check.fileName
      ? `${check.fontFamily} [${check.fileName}]`
      : `${check.fontFamily} [${String(check.fontWeight)} ${check.fontStyle}]`;
    const tag = check.passed ? 'PASS' : 'FAIL';
    lines.push(
      `  [${tag}] ${label} -> ${check.fallback}: shift ${check.adjustedShiftPercent.toFixed(2)}%, size-adjust ${check.sizeAdjustPercent}, rating ${check.rating}`,
    );
    for (const violation of check.violations) {
      lines.push(`         - ${violation.message}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Emits the CLS budget gate report to stderr and exits non-zero when failed.
 * @param {ClsBudgetReport | undefined} budgetReport
 * @param {boolean} jsonMode
 */
function enforceBudgetGate(budgetReport, jsonMode) {
  if (!budgetReport) return;
  if (!jsonMode) {
    process.stderr.write(formatBudgetReportText(budgetReport));
  } else if (!budgetReport.passed) {
    process.stderr.write(
      `CLS Budget Gate FAILED (${budgetReport.summary.failedChecks}/${budgetReport.summary.totalChecks} checks failed).\n`,
    );
  }
  if (!budgetReport.passed) {
    process.exit(1);
  }
}

/**
 * Parses a --max-cls numeric or percentage threshold string.
 * @param {string} raw
 * @returns {number}
 */
function parseMaxClsValue(raw) {
  const trimmed = raw.trim().replace(/%$/, '');
  if (!trimmed) {
    fail(`Invalid --max-cls "${raw}". Expected a non-negative number (e.g. 2.5 or 2.5%).`);
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) {
    fail(`Invalid --max-cls "${raw}". Expected a non-negative number (e.g. 2.5 or 2.5%).`);
  }
  return value;
}

/**
 * Formats a 3-step install guide for terminal/Markdown output.
 * @param {GeneratedInstallGuide} guide
 * @returns {string}
 */
function formatInstallGuideText(guide) {
  const lines = [
    `# Tipo 3-Step Install (${guide.fontFamily} -> ${guide.target})`,
    `# CSS variable: ${guide.cssVariable} | Stack: ${guide.fontFamilyStack}`,
    '',
  ];
  for (const step of guide.steps) {
    lines.push(`## Step ${step.step}: ${step.title}`);
    lines.push(step.description);
    lines.push(`# File: ${step.fileLabel}`);
    lines.push(step.code);
    if (step.secondaryCode && step.secondaryFileLabel) {
      lines.push('');
      lines.push(`# File: ${step.secondaryFileLabel}`);
      lines.push(step.secondaryCode);
    }
    lines.push('');
  }
  return lines.join('\n');
}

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

  /** @type {InstallFrameworkTarget | undefined} */
  let installTarget;
  if (typeof values.install === 'string') {
    if (
      values.install !== 'html' &&
      values.install !== 'tailwind' &&
      values.install !== 'vite' &&
      values.install !== 'nextjs' &&
      values.install !== 'shopify'
    ) {
      fail(
        `Invalid --install "${values.install}". Expected: ${INSTALL_TARGETS.join(', ')}.`,
      );
    }
    installTarget = values.install;
  }

  const includeComments = values['no-comments'] ? false : Boolean(values.comments);
  const publicBase =
    typeof values['public-base'] === 'string' ? values['public-base'] : '/fonts';

  /** @type {number | undefined} */
  const maxCls =
    typeof values['max-cls'] === 'string' ? parseMaxClsValue(values['max-cls']) : undefined;

  /** @type {FallbackAuditRating | undefined} */
  let minRating;
  if (typeof values['min-rating'] === 'string') {
    if (
      values['min-rating'] !== 'excellent' &&
      values['min-rating'] !== 'good' &&
      values['min-rating'] !== 'warn'
    ) {
      fail(
        `Invalid --min-rating "${values['min-rating']}". Expected: ${AUDIT_RATINGS.join(', ')}.`,
      );
    }
    minRating = values['min-rating'];
  }

  const budgetGateEnabled =
    Boolean(values.check) || maxCls !== undefined || minRating !== undefined;

  if (isBatchMode) {
    /** @type {BatchFontEntry[]} */
    const entries = resolvedFiles.map((filePath) => {
      /** @type {Buffer} */
      let rawBuffer;
      try {
        rawBuffer = fs.readFileSync(filePath);
      } catch (err) {
        fail(`Unable to read "${filePath}": ${err instanceof Error ? err.message : String(err)}`);
      }
      const parsed = analyzeFontBuffer(rawBuffer, { charset });
      const fileName = path.basename(filePath);
      return {
        font: parsed,
        fileName,
        fontFamily: typeof values.name === 'string' ? values.name : undefined,
        fontWeight: typeof values.weight === 'string' ? values.weight : undefined,
        fontStyle,
        fontDisplay,
      };
    });

    const batchOutput = generateBatchFallbackCss(entries, {
      fallback: typeof values.fallback === 'string' ? values.fallback : undefined,
      format,
      fontDisplay,
      includeComments,
      publicBase,
    });

    const installGuide = installTarget
      ? generateInstallSnippets(batchOutput, { target: installTarget })
      : undefined;

    const shopifyLiquid =
      typeof values['liquid-out'] === 'string'
        ? generateShopifyLiquidSnippet(batchOutput, { includeComments })
        : undefined;

    const budgetReport = budgetGateEnabled
      ? evaluateClsBudget(batchOutput, { maxCls, minRating })
      : undefined;

    const payload = values.json
      ? `${JSON.stringify(
          {
            ...batchOutput,
            ...(installGuide ? { install: installGuide } : {}),
            ...(shopifyLiquid ? { shopifyLiquid } : {}),
            ...(budgetReport ? { budget: budgetReport } : {}),
          },
          null,
          2,
        )}\n`
      : installGuide
        ? formatInstallGuideText(installGuide)
        : `${batchOutput.css}\n`;

    if (typeof values['preload-out'] === 'string') {
      const preloadPath = path.resolve(process.cwd(), values['preload-out']);
      writeTextFile(preloadPath, `${batchOutput.preloadHtml}\n`);
    }

    if (shopifyLiquid && typeof values['liquid-out'] === 'string') {
      const liquidPath = path.resolve(process.cwd(), values['liquid-out']);
      writeTextFile(liquidPath, `${shopifyLiquid.snippet}\n`);
    }

    const familyNames = batchOutput.families
      .map((f) => `${f.fontFamily} (${f.variants.length})`)
      .join(', ');

    if (typeof values.out === 'string') {
      const outPath = path.resolve(process.cwd(), values.out);
      writeTextFile(outPath, payload);
      process.stderr.write(
        [
          `Wrote batch ${values.json ? 'JSON' : batchOutput.format.toUpperCase()} to ${outPath}`,
          `Families (${batchOutput.families.length}): ${familyNames}`,
          `Total font files: ${batchOutput.totalFonts}`,
          ...(typeof values['preload-out'] === 'string'
            ? [`Wrote preload manifest to ${path.resolve(process.cwd(), values['preload-out'])}`]
            : []),
          ...(typeof values['liquid-out'] === 'string'
            ? [
                `Wrote Shopify Liquid snippet to ${path.resolve(process.cwd(), values['liquid-out'])}`,
              ]
            : []),
          '',
        ].join('\n'),
      );
    } else if (shopifyLiquid && !values.json && !installGuide) {
      process.stderr.write(
        [
          `Wrote Shopify Liquid snippet to ${path.resolve(process.cwd(), String(values['liquid-out']))}`,
          `Families (${batchOutput.families.length}): ${familyNames}`,
          `Assets (${shopifyLiquid.assetFiles.length}): ${shopifyLiquid.assetFiles.join(', ')}`,
          `Preloads (${shopifyLiquid.preloadAssets.length}): ${shopifyLiquid.preloadAssets.join(', ')}`,
          '',
        ].join('\n'),
      );
    } else {
      process.stdout.write(payload);
    }

    enforceBudgetGate(budgetReport, Boolean(values.json));
  } else {
    const resolvedPath = resolvedFiles[0];
    if (!resolvedPath) {
      fail('No font file provided.');
    }

    /** @type {Buffer} */
    let rawBuffer;
    try {
      rawBuffer = fs.readFileSync(resolvedPath);
    } catch (err) {
      fail(`Unable to read "${resolvedPath}": ${err instanceof Error ? err.message : String(err)}`);
    }

    const font = analyzeFontBuffer(rawBuffer, { charset });
    const defaultSrc =
      typeof values.src === 'string' ? values.src : `/fonts/${path.basename(resolvedPath)}`;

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

    const installGuide = installTarget
      ? generateInstallSnippets(output, { target: installTarget })
      : undefined;

    const shopifyLiquid =
      typeof values['liquid-out'] === 'string'
        ? generateShopifyLiquidSnippet(output, { includeComments })
        : undefined;

    const budgetReport = budgetGateEnabled
      ? evaluateClsBudget(output, { maxCls, minRating })
      : undefined;

    const payload = values.json
      ? `${JSON.stringify(
          {
            ...output,
            ...(installGuide ? { install: installGuide } : {}),
            ...(shopifyLiquid ? { shopifyLiquid } : {}),
            ...(budgetReport ? { budget: budgetReport } : {}),
          },
          null,
          2,
        )}\n`
      : installGuide
        ? formatInstallGuideText(installGuide)
        : `${output.css}\n`;

    if (typeof values['preload-out'] === 'string') {
      const preloadPath = path.resolve(process.cwd(), values['preload-out']);
      writeTextFile(preloadPath, `${output.preloadHtml}\n`);
    }

    if (shopifyLiquid && typeof values['liquid-out'] === 'string') {
      const liquidPath = path.resolve(process.cwd(), values['liquid-out']);
      writeTextFile(liquidPath, `${shopifyLiquid.snippet}\n`);
    }

    const axisSummary =
      font.variable?.isVariable && font.variable.axes.length > 0
        ? ` | Axes: ${font.variable.axes.map((a) => `${a.tag} ${a.minValue}..${a.maxValue}`).join(', ')}`
        : '';

    const fallbackSummary = output.fallbackCalculations
      .map((c) => c.fallback.name)
      .join(' -> ');

    if (typeof values.out === 'string') {
      const outPath = path.resolve(process.cwd(), values.out);
      writeTextFile(outPath, payload);
      const { overrides, cls, audit } = output.calculation;
      process.stderr.write(
        [
          `Wrote ${values.json ? 'JSON' : output.format.toUpperCase()} to ${outPath}`,
          `Font: ${font.family} (${font.format.toUpperCase()}, UPM ${font.unitsPerEm}, charset ${font.charset}${axisSummary}) -> Fallback: ${fallbackSummary}`,
          `Overrides: size-adjust ${overrides.sizeAdjustPercent} | ascent ${overrides.ascentOverridePercent} | descent ${overrides.descentOverridePercent} | line-gap ${overrides.lineGapOverridePercent}`,
          `Audit: ${audit.rating.toUpperCase()}${audit.warnings.length > 0 ? ` (${audit.warnings.length} warning${audit.warnings.length === 1 ? '' : 's'})` : ''}`,
          `CLS: ${cls.summary}`,
          `Preload: ${output.preloadHtml}`,
          ...(typeof values['preload-out'] === 'string'
            ? [`Wrote preload manifest to ${path.resolve(process.cwd(), values['preload-out'])}`]
            : []),
          ...(typeof values['liquid-out'] === 'string'
            ? [
                `Wrote Shopify Liquid snippet to ${path.resolve(process.cwd(), values['liquid-out'])}`,
              ]
            : []),
          '',
        ].join('\n'),
      );
    } else if (shopifyLiquid && !values.json && !installGuide) {
      const { overrides, cls, audit } = output.calculation;
      process.stderr.write(
        [
          `Wrote Shopify Liquid snippet to ${path.resolve(process.cwd(), String(values['liquid-out']))}`,
          `Font: ${font.family} (${font.format.toUpperCase()}, UPM ${font.unitsPerEm}, charset ${font.charset}${axisSummary}) -> Fallback: ${fallbackSummary}`,
          `Overrides: size-adjust ${overrides.sizeAdjustPercent} | ascent ${overrides.ascentOverridePercent} | descent ${overrides.descentOverridePercent} | line-gap ${overrides.lineGapOverridePercent}`,
          `Audit: ${audit.rating.toUpperCase()} | ${cls.summary}`,
          '',
        ].join('\n'),
      );
    } else {
      process.stdout.write(payload);
      if (!values.json && process.stderr.isTTY) {
        const { overrides, cls, audit } = output.calculation;
        process.stderr.write(
          [
            '',
            `# Tipo Summary: ${font.family} (${font.format.toUpperCase()}, charset ${font.charset}${axisSummary}) -> ${fallbackSummary}`,
            `# Overrides: size-adjust ${overrides.sizeAdjustPercent}, ascent ${overrides.ascentOverridePercent}, descent ${overrides.descentOverridePercent}, line-gap ${overrides.lineGapOverridePercent}`,
            `# Audit: ${audit.rating.toUpperCase()}${audit.warnings.length > 0 ? ` — ${audit.warnings[0]}` : ''}`,
            `# ${cls.summary}`,
            `# Preload: ${output.preloadHtml}`,
            '',
          ].join('\n'),
        );
      }
    }

    enforceBudgetGate(budgetReport, Boolean(values.json));
  }
} catch (err) {
  if (err instanceof TipoError) {
    fail(`[${err.code}] ${err.message}`);
  }
  fail(err instanceof Error ? err.message : String(err));
}
