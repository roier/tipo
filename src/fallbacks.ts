import { FallbackFontName, FallbackFontProfile, ParsedFontMetrics, TipoError } from './types.js';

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
    platforms: ['macOS', 'iOS'],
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

/**
 * Resolves a fallback font name (case-insensitive, supports common aliases) or custom profile.
 */
export function resolveFallbackProfile(
  input: FallbackFontName | FallbackFontProfile | string,
): FallbackFontProfile {
  if (typeof input === 'object' && input !== null) {
    return input;
  }

  const normalized = input.trim().toLowerCase().replace(/\s+/g, ' ');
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
 * Recommends the best built-in system fallback font for a parsed web font
 * based on its classification and horizontal width proximity.
 */
export function recommendFallback(font: ParsedFontMetrics): FallbackFontProfile {
  if (font.category === 'monospace' || font.isMonospace) {
    return FALLBACK_FONTS['Courier New'];
  }

  const webWidthRatio = font.weightedAvgCharWidth / font.unitsPerEm;

  if (font.category === 'serif') {
    const tnr = FALLBACK_FONTS['Times New Roman'];
    const georgia = FALLBACK_FONTS.Georgia;
    const tnrDiff = Math.abs(webWidthRatio / (tnr.weightedAvgCharWidth / tnr.unitsPerEm) - 1);
    const geoDiff = Math.abs(
      webWidthRatio / (georgia.weightedAvgCharWidth / georgia.unitsPerEm) - 1,
    );
    return geoDiff < tnrDiff ? georgia : tnr;
  }

  // For sans-serif, prefer Arial (highest cross-OS coverage); use Verdana only for notably wide designs.
  const arial = FALLBACK_FONTS.Arial;
  const verdana = FALLBACK_FONTS.Verdana;
  const arialAdjust = webWidthRatio / (arial.weightedAvgCharWidth / arial.unitsPerEm);
  if (arialAdjust > 1.15) {
    return verdana;
  }
  return arial;
}
