import { CharsetPreset, FallbackFontName, FallbackFontProfile, FallbackInput, ParsedFontMetrics, SingleFallbackInput } from './types.js';
/**
 * Verified OpenType metric profiles for major cross-platform system fallback fonts.
 *
 * Vertical metrics (unitsPerEm, ascent, descent, lineGap, capHeight, xHeight) are drawn
 * directly from system font OpenType tables (matching @capsizecss/metrics).
 * `weightedAvgCharWidth` is calibrated against Tipo's blended English + Spanish corpus
 * (verified against metric-identical Liberation Sans/Serif/Mono font binaries).
 */
export declare const FALLBACK_FONTS: Readonly<Record<FallbackFontName, FallbackFontProfile>>;
export declare const FALLBACK_FONT_NAMES: readonly FallbackFontName[];
/**
 * Resolves a fallback font name (case-insensitive, supports common aliases) or custom profile.
 */
export declare function resolveFallbackProfile(input: SingleFallbackInput): FallbackFontProfile;
/**
 * Resolves one or more fallback profiles from a single name/profile, a comma-separated
 * cascade string (e.g. `'Arial,"Helvetica Neue"'`), or an array of names/profiles
 * (e.g. `['SF Pro', 'Segoe UI', 'Arial']`), preserving order and removing duplicates.
 */
export declare function resolveFallbackProfiles(input: FallbackInput): FallbackFontProfile[];
/**
 * Returns the calibrated weighted average character advance width for a fallback profile
 * under the requested charset preset (falling back to scaled `weightedAvgCharWidth`).
 */
export declare function getFallbackAvgCharWidth(profile: FallbackFontProfile, charset?: CharsetPreset): number;
/**
 * Recommends the best built-in system fallback font for a parsed web font
 * based on its classification and horizontal width proximity.
 */
export declare function recommendFallback(font: ParsedFontMetrics): FallbackFontProfile;
