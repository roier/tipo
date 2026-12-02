import {
  CharsetPreset,
  FallbackFontName,
  FallbackFontProfile,
  FallbackInput,
  ParsedFontMetrics,
  SingleFallbackInput,
  TipoError,
} from './types.js';

/**
 * Verified OpenType metric profiles for major cross-platform system fallback fonts.
 *
 * Vertical metrics (unitsPerEm, ascent, descent, lineGap, capHeight, xHeight) are drawn
 * directly from system font OpenType tables (matching @capsizecss/metrics).
 * `weightedAvgCharWidth` is calibrated against Tipo's blended English + Spanish corpus
 * (verified against metric-identical Liberation Sans/Serif/Mono font binaries).
 */
export const FALLBACK_FONTS: Readonly<Record<FallbackFontName, FallbackFontProfile>> = {
  Arial: {
    name: 'Arial',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Arial'],
    unitsPerEm: 2048,
    ascent: 1854,
    descent: -434,
    lineGap: 67,
    capHeight: 1467,
    xHeight: 1062,
    xAvgCharWidth: 904,
    weightedAvgCharWidth: 938.4,
    charsetAvgCharWidth: {
      'en-es': 938.4,
      'latin-ext': 957.03,
      cjk: 1072.9,
    },
    platforms: ['Windows', 'macOS', 'iOS', 'Linux (Liberation Sans)'],
  },
  'Helvetica Neue': {
    name: 'Helvetica Neue',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Helvetica Neue', 'Helvetica'],
    unitsPerEm: 1000,
    ascent: 952,
    descent: -213,
    lineGap: 28,
    capHeight: 714,
    xHeight: 517,
    xAvgCharWidth: 449,
    weightedAvgCharWidth: 466.1,
    charsetAvgCharWidth: {
      'en-es': 466.1,
      'latin-ext': 475.4,
      cjk: 532.9,
    },
    platforms: ['macOS', 'iOS'],
  },
  'SF Pro': {
    name: 'SF Pro',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['SF Pro', 'SF Pro Text', 'SFNS', 'San Francisco'],
    unitsPerEm: 2048,
    ascent: 1980,
    descent: -432,
    lineGap: 0,
    capHeight: 1443,
    xHeight: 1040,
    xAvgCharWidth: 853,
    weightedAvgCharWidth: 876.7,
    charsetAvgCharWidth: {
      'en-es': 876.7,
      'latin-ext': 894.1,
      cjk: 1002.4,
    },
    platforms: ['macOS', 'iOS', 'iPadOS'],
  },
  'Segoe UI': {
    name: 'Segoe UI',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Segoe UI', 'SegoeUI'],
    unitsPerEm: 2048,
    ascent: 2210,
    descent: -514,
    lineGap: 0,
    capHeight: 1434,
    xHeight: 1024,
    xAvgCharWidth: 908,
    weightedAvgCharWidth: 933.3,
    charsetAvgCharWidth: {
      'en-es': 933.3,
      'latin-ext': 951.8,
      cjk: 1067.1,
    },
    platforms: ['Windows'],
  },
  'Liberation Sans': {
    name: 'Liberation Sans',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Liberation Sans', 'Liberation Sans Regular'],
    unitsPerEm: 2048,
    ascent: 1854,
    descent: -434,
    lineGap: 67,
    capHeight: 1409,
    xHeight: 1082,
    xAvgCharWidth: 1187,
    weightedAvgCharWidth: 938.4,
    charsetAvgCharWidth: {
      'en-es': 938.4,
      'latin-ext': 957.03,
      cjk: 1072.9,
    },
    platforms: ['Linux', 'ChromeOS'],
  },
  'Noto Sans': {
    name: 'Noto Sans',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Noto Sans', 'Noto Sans Regular'],
    unitsPerEm: 1000,
    ascent: 1069,
    descent: -293,
    lineGap: 0,
    capHeight: 714,
    xHeight: 536,
    xAvgCharWidth: 474,
    weightedAvgCharWidth: 487.2,
    charsetAvgCharWidth: {
      'en-es': 487.2,
      'latin-ext': 496.9,
      cjk: 557.0,
    },
    platforms: ['Linux', 'Android', 'ChromeOS'],
  },
  'Times New Roman': {
    name: 'Times New Roman',
    category: 'serif',
    genericFamily: 'serif',
    localNames: ['Times New Roman', 'Times'],
    unitsPerEm: 2048,
    ascent: 1825,
    descent: -443,
    lineGap: 87,
    capHeight: 1356,
    xHeight: 916,
    xAvgCharWidth: 819,
    weightedAvgCharWidth: 846.69,
    charsetAvgCharWidth: {
      'en-es': 846.69,
      'latin-ext': 867.63,
      cjk: 985.37,
    },
    platforms: ['Windows', 'macOS', 'iOS', 'Linux (Liberation Serif)'],
  },
  Georgia: {
    name: 'Georgia',
    category: 'serif',
    genericFamily: 'serif',
    localNames: ['Georgia'],
    unitsPerEm: 2048,
    ascent: 1878,
    descent: -449,
    lineGap: 0,
    capHeight: 1419,
    xHeight: 986,
    xAvgCharWidth: 913,
    weightedAvgCharWidth: 944.0,
    charsetAvgCharWidth: {
      'en-es': 944.0,
      'latin-ext': 967.3,
      cjk: 1098.6,
    },
    platforms: ['Windows', 'macOS', 'iOS'],
  },
  Roboto: {
    name: 'Roboto',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Roboto', 'Roboto Regular'],
    unitsPerEm: 2048,
    ascent: 1900,
    descent: -500,
    lineGap: 0,
    capHeight: 1456,
    xHeight: 1082,
    xAvgCharWidth: 911,
    weightedAvgCharWidth: 945.6,
    charsetAvgCharWidth: {
      'en-es': 945.6,
      'latin-ext': 964.4,
      cjk: 1081.1,
    },
    platforms: ['Android', 'ChromeOS', 'Linux'],
  },
  Verdana: {
    name: 'Verdana',
    category: 'sans-serif',
    genericFamily: 'sans-serif',
    localNames: ['Verdana'],
    unitsPerEm: 2048,
    ascent: 2059,
    descent: -430,
    lineGap: 0,
    capHeight: 1489,
    xHeight: 1117,
    xAvgCharWidth: 1091,
    weightedAvgCharWidth: 1132.5,
    charsetAvgCharWidth: {
      'en-es': 1132.5,
      'latin-ext': 1155.0,
      cjk: 1294.8,
    },
    platforms: ['Windows', 'macOS'],
  },
  'Courier New': {
    name: 'Courier New',
    category: 'monospace',
    genericFamily: 'monospace',
    localNames: ['Courier New', 'Courier'],
    unitsPerEm: 2048,
    ascent: 1705,
    descent: -615,
    lineGap: 0,
    capHeight: 1170,
    xHeight: 866,
    xAvgCharWidth: 1229,
    weightedAvgCharWidth: 1229,
    charsetAvgCharWidth: {
      'en-es': 1229,
      'latin-ext': 1229,
      cjk: 1229,
    },
    platforms: ['Windows', 'macOS', 'iOS', 'Linux (Liberation Mono)'],
  },
};

export const FALLBACK_FONT_NAMES: readonly FallbackFontName[] = Object.keys(
  FALLBACK_FONTS,
) as FallbackFontName[];

const FALLBACK_ALIASES: Readonly<Record<string, FallbackFontName>> = {
  arial: 'Arial',
  'helvetica neue': 'Helvetica Neue',
  'helvetica-neue': 'Helvetica Neue',
  helvetica: 'Helvetica Neue',
  'sf pro': 'SF Pro',
  'sf-pro': 'SF Pro',
  'sf pro text': 'SF Pro',
  'sf pro display': 'SF Pro',
  sfns: 'SF Pro',
  'san francisco': 'SF Pro',
  'san-francisco': 'SF Pro',
  '-apple-system': 'SF Pro',
  'apple-system': 'SF Pro',
  blinkmacsystemfont: 'SF Pro',
  'system-ui': 'SF Pro',
  'segoe ui': 'Segoe UI',
  'segoe-ui': 'Segoe UI',
  segoeui: 'Segoe UI',
  'liberation sans': 'Liberation Sans',
  'liberation-sans': 'Liberation Sans',
  liberationsans: 'Liberation Sans',
  'noto sans': 'Noto Sans',
  'noto-sans': 'Noto Sans',
  notosans: 'Noto Sans',
  'times new roman': 'Times New Roman',
  'times-new-roman': 'Times New Roman',
  times: 'Times New Roman',
  georgia: 'Georgia',
  roboto: 'Roboto',
  verdana: 'Verdana',
  'courier new': 'Courier New',
  'courier-new': 'Courier New',
  courier: 'Courier New',
};

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Splits a comma-separated fallback list while respecting single or double quotes
 * (e.g. `Arial,"Helvetica Neue", 'SF Pro'`).
 */
function splitFallbackListString(raw: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quoteChar: '"' | "'" | null = null;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quoteChar !== null) {
      if (ch === quoteChar) {
        quoteChar = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quoteChar = ch;
      continue;
    }

    if (ch === ',') {
      const cleaned = stripWrappingQuotes(current);
      if (cleaned.length > 0) {
        parts.push(cleaned);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = stripWrappingQuotes(current);
  if (tail.length > 0) {
    parts.push(tail);
  }

  return parts;
}

/**
 * Resolves a fallback font name (case-insensitive, supports common aliases) or custom profile.
 */
export function resolveFallbackProfile(
  input: SingleFallbackInput,
): FallbackFontProfile {
  if (typeof input === 'object' && input !== null) {
    return input;
  }

  const normalized = stripWrappingQuotes(input).toLowerCase().replace(/\s+/g, ' ');
  const matchedName = FALLBACK_ALIASES[normalized];
  if (matchedName) {
    return FALLBACK_FONTS[matchedName];
  }

  throw new TipoError(
    'UNKNOWN_FALLBACK',
    `Unknown fallback font "${input}". Supported fallbacks: ${FALLBACK_FONT_NAMES.join(', ')}`,
  );
}

/**
 * Resolves one or more fallback profiles from a single name/profile, a comma-separated
 * cascade string (e.g. `'Arial,"Helvetica Neue"'`), or an array of names/profiles
 * (e.g. `['SF Pro', 'Segoe UI', 'Arial']`), preserving order and removing duplicates.
 */
export function resolveFallbackProfiles(input: FallbackInput): FallbackFontProfile[] {
  const rawItems: SingleFallbackInput[] = Array.isArray(input)
    ? [...input]
    : typeof input === 'string'
      ? splitFallbackListString(input)
      : [input];

  const flattened: FallbackFontProfile[] = [];
  const seenNames = new Set<string>();

  for (const item of rawItems) {
    if (typeof item === 'string') {
      const subParts = splitFallbackListString(item);
      for (const part of subParts) {
        const profile = resolveFallbackProfile(part);
        if (!seenNames.has(profile.name)) {
          seenNames.add(profile.name);
          flattened.push(profile);
        }
      }
    } else if (typeof item === 'object' && item !== null) {
      if (!seenNames.has(item.name)) {
        seenNames.add(item.name);
        flattened.push(item);
      }
    }
  }

  if (flattened.length === 0) {
    throw new TipoError(
      'UNKNOWN_FALLBACK',
      `Fallback list is empty. Supported fallbacks: ${FALLBACK_FONT_NAMES.join(', ')}`,
    );
  }

  return flattened;
}

/**
 * Returns the calibrated weighted average character advance width for a fallback profile
 * under the requested charset preset (falling back to scaled `weightedAvgCharWidth`).
 */
export function getFallbackAvgCharWidth(
  profile: FallbackFontProfile,
  charset: CharsetPreset = 'en-es',
): number {
  const explicit = profile.charsetAvgCharWidth?.[charset];
  if (explicit !== undefined && explicit > 0) {
    return explicit;
  }
  if (charset === 'en-es' || profile.category === 'monospace') {
    return profile.weightedAvgCharWidth;
  }
  // Proportional fallback calibration factors when a custom FallbackFontProfile
  // doesn't supply explicit charsetAvgCharWidth values.
  if (charset === 'latin-ext') {
    return Number((profile.weightedAvgCharWidth * 1.02).toFixed(2));
  }
  // CJK/Latin bilingual UI distribution has fewer spaces and more numerals/uppercase
  return Number((profile.weightedAvgCharWidth * 1.143).toFixed(2));
}

/**
 * Recommends the best built-in system fallback font for a parsed web font
 * based on its classification and horizontal width proximity.
 */
export function recommendFallback(font: ParsedFontMetrics): FallbackFontProfile {
  if (font.category === 'monospace' || font.isMonospace) {
    return FALLBACK_FONTS['Courier New'];
  }

  const charset = font.charset ?? 'en-es';
  const webWidthRatio = font.weightedAvgCharWidth / font.unitsPerEm;

  if (font.category === 'serif') {
    const tnr = FALLBACK_FONTS['Times New Roman'];
    const georgia = FALLBACK_FONTS.Georgia;
    const tnrDiff = Math.abs(
      webWidthRatio / (getFallbackAvgCharWidth(tnr, charset) / tnr.unitsPerEm) - 1,
    );
    const geoDiff = Math.abs(
      webWidthRatio / (getFallbackAvgCharWidth(georgia, charset) / georgia.unitsPerEm) - 1,
    );
    return geoDiff < tnrDiff ? georgia : tnr;
  }

  // For sans-serif, prefer Arial (highest cross-OS coverage); use Verdana only for notably wide designs.
  const arial = FALLBACK_FONTS.Arial;
  const verdana = FALLBACK_FONTS.Verdana;
  const arialAdjust = webWidthRatio / (getFallbackAvgCharWidth(arial, charset) / arial.unitsPerEm);
  if (arialAdjust > 1.15) {
    return verdana;
  }
  return arial;
}
