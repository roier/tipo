import { unzlibSync } from 'fflate';
import { BinaryReader, toUint8Array } from './reader.js';
import { decodeWoff2, normalizeWoff2Hmtx } from './woff2.js';
import {
  CharsetPreset,
  CharWidthSample,
  FontFormat,
  FontStyle,
  FontVariationAxis,
  FvarTableMetrics,
  HeadTableMetrics,
  HheaTableMetrics,
  NameTableMetrics,
  Os2TableMetrics,
  ParsedFontMetrics,
  ParseFontOptions,
  TipoError,
  VariableFontMetrics,
} from './types.js';

export const CHARSET_PRESETS: readonly CharsetPreset[] = ['en-es', 'latin-ext', 'cjk'];

/**
 * Blended English + Spanish web-copy character frequency table (weights sum to 1.000).
 * Captures real-world prose widths across English and Spanish storefronts, including
 * space, lowercase Latin, uppercase sentence initials, and Spanish diacritics.
 */
export const EN_ES_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]> = [
  [' ', 0.166],
  // Lowercase a-z (77.5% combined EN/ES frequency)
  ['e', 0.105],
  ['a', 0.084],
  ['o', 0.068],
  ['s', 0.059],
  ['n', 0.057],
  ['r', 0.053],
  ['i', 0.053],
  ['t', 0.052],
  ['l', 0.039],
  ['d', 0.038],
  ['c', 0.031],
  ['u', 0.029],
  ['h', 0.025],
  ['m', 0.023],
  ['p', 0.019],
  ['b', 0.013],
  ['g', 0.013],
  ['v', 0.009],
  ['y', 0.011],
  ['f', 0.011],
  ['w', 0.008],
  ['q', 0.005],
  ['k', 0.004],
  ['j', 0.003],
  ['x', 0.002],
  ['z', 0.002],
  // Spanish diacritics (~1.4%)
  ['á', 0.0035],
  ['é', 0.0035],
  ['í', 0.0025],
  ['ó', 0.0025],
  ['ú', 0.001],
  ['ñ', 0.001],
  // Uppercase A-Z (~4.5% sentence starts / headings / brand names)
  ['T', 0.006],
  ['S', 0.005],
  ['C', 0.004],
  ['A', 0.004],
  ['E', 0.004],
  ['P', 0.003],
  ['M', 0.003],
  ['R', 0.003],
  ['D', 0.0025],
  ['L', 0.0025],
  ['N', 0.002],
  ['B', 0.002],
  ['I', 0.002],
  ['O', 0.002],
];

/**
 * Pan-European Latin Extended character frequency table (weights sum to 1.000).
 * Balances German, French, Portuguese, Spanish, and Polish prose distributions,
 * including higher noun capitalization and European diacritics.
 */
export const LATIN_EXT_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]> = [
  [' ', 0.148],
  // Lowercase a-z (72.7%)
  ['e', 0.098],
  ['n', 0.06],
  ['i', 0.056],
  ['a', 0.054],
  ['r', 0.052],
  ['s', 0.049],
  ['t', 0.046],
  ['o', 0.04],
  ['u', 0.031],
  ['d', 0.03],
  ['l', 0.028],
  ['c', 0.026],
  ['m', 0.023],
  ['g', 0.018],
  ['p', 0.017],
  ['h', 0.016],
  ['b', 0.014],
  ['z', 0.013],
  ['k', 0.012],
  ['w', 0.011],
  ['f', 0.01],
  ['v', 0.008],
  ['y', 0.006],
  ['j', 0.004],
  ['q', 0.003],
  ['x', 0.002],
  // Pan-European Latin Extended diacritics (6.5%: FR/ES/PT/DE/PL)
  ['é', 0.008],
  ['è', 0.004],
  ['ê', 0.002],
  ['à', 0.004],
  ['ç', 0.003],
  ['ô', 0.002],
  ['á', 0.004],
  ['í', 0.003],
  ['ó', 0.003],
  ['ú', 0.002],
  ['ñ', 0.002],
  ['ã', 0.003],
  ['õ', 0.002],
  ['ä', 0.004],
  ['ö', 0.003],
  ['ü', 0.004],
  ['ß', 0.003],
  ['ł', 0.002],
  ['ą', 0.0015],
  ['ę', 0.0015],
  ['ś', 0.001],
  ['ć', 0.001],
  ['ż', 0.001],
  ['ń', 0.001],
  // Uppercase A-Z (6.0% — reflects German noun capitalization and European headings)
  ['S', 0.006],
  ['D', 0.005],
  ['B', 0.005],
  ['K', 0.004],
  ['G', 0.004],
  ['M', 0.004],
  ['A', 0.004],
  ['E', 0.004],
  ['W', 0.004],
  ['P', 0.004],
  ['T', 0.004],
  ['C', 0.003],
  ['R', 0.003],
  ['V', 0.003],
  ['L', 0.003],
];

/**
 * Mixed CJK + Latin proportional fallback frequency table for bilingual UIs (weights sum to 1.000).
 * Combines common Han/Kanji ideographs, Japanese kana, Hangul, and CJK punctuation (52%)
 * with bilingual UI Latin tokens, numerals, and acronyms (48%).
 */
export const CJK_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]> = [
  // Common Han / Kanji ideographs (30.0%)
  ['的', 0.03],
  ['一', 0.025],
  ['是', 0.022],
  ['不', 0.02],
  ['了', 0.02],
  ['人', 0.02],
  ['在', 0.018],
  ['有', 0.018],
  ['中', 0.018],
  ['国', 0.016],
  ['大', 0.016],
  ['上', 0.015],
  ['日', 0.016],
  ['本', 0.016],
  ['年', 0.015],
  ['月', 0.015],
  // Common Japanese Hiragana (16.0%)
  ['の', 0.02],
  ['に', 0.018],
  ['は', 0.018],
  ['を', 0.016],
  ['た', 0.016],
  ['が', 0.015],
  ['で', 0.015],
  ['て', 0.014],
  ['と', 0.014],
  ['し', 0.014],
  // Common Hangul & CJK punctuation (6.0%)
  ['이', 0.012],
  ['다', 0.012],
  ['의', 0.012],
  ['、', 0.012],
  ['。', 0.012],
  // Bilingual UI Latin + numerals + scarce inter-word spaces (48.0%)
  [' ', 0.04],
  ['0', 0.018],
  ['1', 0.016],
  ['2', 0.014],
  ['3', 0.012],
  ['4', 0.01],
  ['5', 0.012],
  ['6', 0.01],
  ['7', 0.01],
  ['8', 0.009],
  ['9', 0.009],
  ['e', 0.025],
  ['a', 0.02],
  ['o', 0.018],
  ['i', 0.018],
  ['n', 0.017],
  ['r', 0.016],
  ['s', 0.016],
  ['t', 0.016],
  ['l', 0.012],
  ['c', 0.011],
  ['u', 0.01],
  ['d', 0.01],
  ['m', 0.009],
  ['p', 0.008],
  ['g', 0.007],
  ['h', 0.007],
  ['A', 0.012],
  ['S', 0.011],
  ['C', 0.01],
  ['M', 0.01],
  ['P', 0.01],
  ['T', 0.01],
  ['E', 0.009],
  ['I', 0.009],
  ['N', 0.008],
  ['O', 0.008],
  ['R', 0.007],
  ['D', 0.006],
];

export const CHARSET_FREQUENCY_TABLES: Readonly<
  Record<CharsetPreset, ReadonlyArray<readonly [string, number]>>
> = {
  'en-es': EN_ES_CHAR_FREQUENCIES,
  'latin-ext': LATIN_EXT_CHAR_FREQUENCIES,
  cjk: CJK_CHAR_FREQUENCIES,
};

function resolveCharsetPreset(charset: CharsetPreset | undefined): CharsetPreset {
  if (charset === undefined) return 'en-es';
  if (charset === 'en-es' || charset === 'latin-ext' || charset === 'cjk') {
    return charset;
  }
  throw new TipoError(
    'INVALID_OPTION',
    `Unsupported charset preset "${String(charset)}". Supported presets: ${CHARSET_PRESETS.join(', ')}`,
  );
}

const SFNT_TTF_SCALER = 0x00010000;
const SFNT_TRUE_SCALER = 0x74727565; // 'true'
const SFNT_TYP1_SCALER = 0x74797031; // 'typ1'
const SFNT_OTTO_SCALER = 0x4f54544f; // 'OTTO'
const SFNT_TTCF_SCALER = 0x74746366; // 'ttcf'
const WOFF1_SIGNATURE = 0x774f4646;  // 'wOFF'
const WOFF2_SIGNATURE = 0x774f4632;  // 'wOF2'

/**
 * Detects the binary font container format from its 4-byte magic signature.
 */
export function detectFontFormat(input: ArrayBuffer | ArrayBufferView): FontFormat {
  const bytes = toUint8Array(input);
  if (bytes.byteLength < 12) {
    throw new TipoError('EMPTY_INPUT', 'Font buffer is empty or shorter than 12 bytes');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, false);

  if (magic === WOFF2_SIGNATURE) return 'woff2';
  if (magic === WOFF1_SIGNATURE) return 'woff';
  if (magic === SFNT_OTTO_SCALER) return 'otf';
  if (
    magic === SFNT_TTF_SCALER ||
    magic === SFNT_TRUE_SCALER ||
    magic === SFNT_TYP1_SCALER
  ) {
    return 'ttf';
  }
  if (magic === SFNT_TTCF_SCALER) {
    // TrueType Collection — inspect first font's scaler at offset table[0]
    if (bytes.byteLength >= 16) {
      const firstOffset = view.getUint32(12, false);
      if (firstOffset + 4 <= bytes.byteLength) {
        const innerMagic = view.getUint32(firstOffset, false);
        return innerMagic === SFNT_OTTO_SCALER ? 'otf' : 'ttf';
      }
    }
    return 'ttf';
  }

  const tag = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  throw new TipoError(
    'UNSUPPORTED_FORMAT',
    `Unsupported font binary signature 0x${magic.toString(16).padStart(8, '0')} ("${tag}"). Supported formats: .ttf, .otf, .woff, .woff2`,
  );
}

interface ExtractedTables {
  format: FontFormat;
  tables: Map<string, Uint8Array>;
  presentTables: string[];
  woff2Hmtx?: { entry: ReturnType<typeof decodeWoff2>['tables'] extends Map<string, infer V> ? V : never };
}

function extractSfntTables(bytes: Uint8Array, format: FontFormat): ExtractedTables {
  const reader = new BinaryReader(bytes);
  let headerOffset = 0;
  const firstMagic = reader.getUint32(0);

  if (firstMagic === SFNT_TTCF_SCALER) {
    reader.seek(8);
    const numFonts = reader.readUint32();
    if (numFonts === 0) {
      throw new TipoError('CORRUPT_HEADER', 'TrueType Collection contains 0 fonts');
    }
    headerOffset = reader.readUint32();
  }

  reader.seek(headerOffset);
  const _scaler = reader.readUint32();
  const numTables = reader.readUint16();
  reader.skip(6); // searchRange, entrySelector, rangeShift

  if (numTables === 0 || numTables > 256) {
    throw new TipoError('CORRUPT_HEADER', `Invalid SFNT table count: ${numTables}`);
  }

  const tables = new Map<string, Uint8Array>();
  const presentTables: string[] = [];

  for (let i = 0; i < numTables; i += 1) {
    const tag = reader.readTag();
    const _checksum = reader.readUint32();
    const offset = reader.readUint32();
    const length = reader.readUint32();

    if (offset + length > bytes.byteLength) {
      throw new TipoError(
        'CORRUPT_TABLE',
        `SFNT table "${tag}" extends past end of file (${offset} + ${length} > ${bytes.byteLength})`,
      );
    }

    tables.set(tag, bytes.subarray(offset, offset + length));
    presentTables.push(tag);
  }

  return { format, tables, presentTables };
}

function extractWoff1Tables(
  bytes: Uint8Array,
  customInflate?: (data: Uint8Array) => Uint8Array,
): ExtractedTables {
  const reader = new BinaryReader(bytes);
  if (reader.length < 44) {
    throw new TipoError('CORRUPT_HEADER', 'WOFF 1.0 file is shorter than 44-byte header');
  }

  const signature = reader.readTag();
  if (signature !== 'wOFF') {
    throw new TipoError('CORRUPT_HEADER', `Invalid WOFF 1.0 signature "${signature}"`);
  }

  const _flavor = reader.readUint32();
  const declaredLength = reader.readUint32();
  const numTables = reader.readUint16();
  const reserved = reader.readUint16();
  // totalSfntSize(4), majorVersion(2), minorVersion(2), metaOffset(4), metaLength(4), metaOrigLength(4), privOffset(4), privLength(4)
  reader.skip(28);

  if (reserved !== 0) {
    throw new TipoError('CORRUPT_HEADER', `WOFF 1.0 reserved field must be 0 (got ${reserved})`);
  }
  if (declaredLength > bytes.byteLength) {
    throw new TipoError(
      'CORRUPT_HEADER',
      `WOFF 1.0 header declares ${declaredLength} bytes but buffer has ${bytes.byteLength} bytes`,
    );
  }

  // Only decompress tables we actually inspect for metrics to stay fast and memory-efficient.
  const REQUIRED_OR_USEFUL = new Set([
    'head',
    'hhea',
    'OS/2',
    'name',
    'cmap',
    'hmtx',
    'maxp',
    'post',
    'fvar',
  ]);
  const inflate = customInflate ?? ((data: Uint8Array) => unzlibSync(data));

  const tables = new Map<string, Uint8Array>();
  const presentTables: string[] = [];

  for (let i = 0; i < numTables; i += 1) {
    const tag = reader.readTag();
    const offset = reader.readUint32();
    const compLength = reader.readUint32();
    const origLength = reader.readUint32();
    const _origChecksum = reader.readUint32();

    presentTables.push(tag);
    if (!REQUIRED_OR_USEFUL.has(tag)) {
      continue;
    }

    if (offset + compLength > bytes.byteLength) {
      throw new TipoError(
        'CORRUPT_TABLE',
        `WOFF 1.0 table "${tag}" extends past end of file (${offset} + ${compLength} > ${bytes.byteLength})`,
      );
    }

    const slice = bytes.subarray(offset, offset + compLength);
    if (compLength === origLength) {
      tables.set(tag, slice);
    } else if (compLength < origLength) {
      try {
        const decompressed = inflate(slice);
        if (decompressed.byteLength !== origLength) {
          throw new TipoError(
            'DECOMPRESSION_FAILED',
            `WOFF 1.0 table "${tag}" decompressed to ${decompressed.byteLength} bytes, expected ${origLength}`,
          );
        }
        tables.set(tag, decompressed);
      } catch (err) {
        if (err instanceof TipoError) throw err;
        throw new TipoError(
          'DECOMPRESSION_FAILED',
          `Failed to zlib-decompress WOFF 1.0 table "${tag}": ${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        );
      }
    } else {
      throw new TipoError(
        'CORRUPT_TABLE',
        `WOFF 1.0 table "${tag}" compressed length (${compLength}) exceeds original length (${origLength})`,
      );
    }
  }

  return { format: 'woff', tables, presentTables };
}

function parseHead(bytes: Uint8Array): HeadTableMetrics {
  const reader = new BinaryReader(bytes);
  if (reader.length < 54) {
    throw new TipoError('CORRUPT_TABLE', `head table too short (${reader.length} bytes, need 54)`);
  }
  reader.seek(18);
  const unitsPerEm = reader.readUint16();
  if (unitsPerEm < 16 || unitsPerEm > 16384) {
    throw new TipoError('CORRUPT_TABLE', `Invalid head.unitsPerEm value: ${unitsPerEm}`);
  }
  reader.seek(36);
  const xMin = reader.readInt16();
  const yMin = reader.readInt16();
  const xMax = reader.readInt16();
  const yMax = reader.readInt16();
  const macStyle = reader.readUint16();

  return { unitsPerEm, xMin, yMin, xMax, yMax, macStyle };
}

function parseHhea(bytes: Uint8Array): HheaTableMetrics {
  const reader = new BinaryReader(bytes);
  if (reader.length < 36) {
    throw new TipoError('CORRUPT_TABLE', `hhea table too short (${reader.length} bytes, need 36)`);
  }
  reader.seek(4);
  const ascender = reader.readInt16();
  const descender = reader.readInt16();
  const lineGap = reader.readInt16();
  const advanceWidthMax = reader.readUint16();
  reader.seek(34);
  const numberOfHMetrics = reader.readUint16();

  return { ascender, descender, lineGap, advanceWidthMax, numberOfHMetrics };
}

function parseMaxp(bytes: Uint8Array | undefined, fallbackNumGlyphs: number): number {
  if (!bytes || bytes.byteLength < 6) return fallbackNumGlyphs;
  const reader = new BinaryReader(bytes);
  reader.seek(4);
  return reader.readUint16();
}

function parsePostFixedPitch(bytes: Uint8Array | undefined): boolean {
  if (!bytes || bytes.byteLength < 16) return false;
  const reader = new BinaryReader(bytes);
  reader.seek(12);
  return reader.readUint32() !== 0;
}

function readFixed16_16(reader: BinaryReader): number {
  const raw = reader.readInt32();
  return Math.round((raw / 65536) * 10000) / 10000;
}

/**
 * Parses the OpenType `fvar` (Font Variations) table to extract variation axes
 * (`wght`, `wdth`, `opsz`, `slnt`, `ital`, etc.) with Fixed 16.16 coordinate ranges.
 */
function parseFvar(bytes: Uint8Array | undefined): FvarTableMetrics | null {
  if (!bytes || bytes.byteLength < 16) return null;
  const reader = new BinaryReader(bytes);
  const majorVersion = reader.readUint16();
  const minorVersion = reader.readUint16();
  const axesArrayOffset = reader.readUint16();
  const _reserved = reader.readUint16();
  const axesCount = reader.readUint16();
  const axisSize = reader.readUint16();
  // instanceCount(2), instanceSize(2) follow at bytes 12..15

  if (axesCount === 0 || axisSize < 20) {
    return {
      majorVersion,
      minorVersion,
      axesCount,
      axisSize,
      axes: [],
    };
  }

  const axes: FontVariationAxis[] = [];
  for (let i = 0; i < axesCount; i += 1) {
    const recordStart = axesArrayOffset + i * axisSize;
    if (recordStart + 20 > reader.length) break;
    reader.seek(recordStart);
    const tag = reader.readTag();
    const minValue = readFixed16_16(reader);
    const defaultValue = readFixed16_16(reader);
    const maxValue = readFixed16_16(reader);
    const flags = reader.readUint16();
    const axisNameID = reader.readUint16();

    axes.push({
      tag,
      minValue,
      defaultValue,
      maxValue,
      flags,
      axisNameID,
    });
  }

  return {
    majorVersion,
    minorVersion,
    axesCount,
    axisSize,
    axes,
  };
}

function buildVariableFontMetrics(fvar: FvarTableMetrics | null): VariableFontMetrics {
  if (!fvar || fvar.axes.length === 0) {
    return {
      isVariable: false,
      axes: [],
    };
  }

  const wghtAxis = fvar.axes.find((axis) => axis.tag === 'wght');
  const weightRange: [number, number] | undefined =
    wghtAxis && Number.isFinite(wghtAxis.minValue) && Number.isFinite(wghtAxis.maxValue)
      ? [
          Math.min(wghtAxis.minValue, wghtAxis.maxValue),
          Math.max(wghtAxis.minValue, wghtAxis.maxValue),
        ]
      : undefined;

  return {
    isVariable: true,
    axes: fvar.axes,
    ...(weightRange ? { weightRange } : {}),
  };
}

function parseOs2(bytes: Uint8Array | undefined): Os2TableMetrics | null {
  if (!bytes || bytes.byteLength < 78) return null;
  const reader = new BinaryReader(bytes);
  const version = reader.readUint16();
  const xAvgCharWidth = reader.readInt16();
  const usWeightClass = reader.readUint16();
  const usWidthClass = reader.readUint16();

  reader.seek(30);
  const sFamilyClass = reader.readInt16();
  const panose: number[] = [];
  for (let i = 0; i < 10; i += 1) {
    panose.push(reader.readUint8());
  }

  reader.seek(62);
  const fsSelection = reader.readUint16();

  reader.seek(68);
  const sTypoAscender = reader.readInt16();
  const sTypoDescender = reader.readInt16();
  const sTypoLineGap = reader.readInt16();
  const usWinAscent = reader.readUint16();
  const usWinDescent = reader.readUint16();

  let sxHeight: number | null = null;
  let sCapHeight: number | null = null;

  if (version >= 2 && reader.length >= 90) {
    reader.seek(86);
    const xh = reader.readInt16();
    const ch = reader.readInt16();
    sxHeight = xh > 0 ? xh : null;
    sCapHeight = ch > 0 ? ch : null;
  }

  return {
    version,
    xAvgCharWidth,
    usWeightClass,
    usWidthClass,
    sFamilyClass,
    panose,
    fsSelection,
    sTypoAscender,
    sTypoDescender,
    sTypoLineGap,
    usWinAscent,
    usWinDescent,
    sxHeight,
    sCapHeight,
  };
}

function decodeUtf16Be(slice: Uint8Array): string {
  let result = '';
  for (let i = 0; i + 1 < slice.byteLength; i += 2) {
    const codeUnit = (slice[i]! << 8) | slice[i + 1]!;
    if (codeUnit !== 0) {
      result += String.fromCharCode(codeUnit);
    }
  }
  return result.trim();
}

function decodeMacRoman(slice: Uint8Array): string {
  let result = '';
  for (let i = 0; i < slice.byteLength; i += 1) {
    const byte = slice[i]!;
    if (byte !== 0) {
      result += String.fromCharCode(byte);
    }
  }
  return result.trim();
}

function parseName(bytes: Uint8Array | undefined): NameTableMetrics {
  const empty: NameTableMetrics = {
    fontFamily: 'Unknown Font',
    fontSubfamily: 'Regular',
    fullName: 'Unknown Font',
    postScriptName: 'UnknownFont',
    typographicFamily: null,
    typographicSubfamily: null,
    version: null,
  };

  if (!bytes || bytes.byteLength < 6) return empty;
  const reader = new BinaryReader(bytes);
  const _format = reader.readUint16();
  const count = reader.readUint16();
  const stringOffset = reader.readUint16();

  // Score each record so Windows English UTF-16BE > Unicode > Windows any > Mac English > Mac any
  const bestByNameId = new Map<number, { priority: number; value: string }>();

  for (let i = 0; i < count; i += 1) {
    if (reader.offset + 12 > reader.length) break;
    const platformID = reader.readUint16();
    const encodingID = reader.readUint16();
    const languageID = reader.readUint16();
    const nameID = reader.readUint16();
    const length = reader.readUint16();
    const offset = reader.readUint16();

    if (
      nameID !== 1 &&
      nameID !== 2 &&
      nameID !== 4 &&
      nameID !== 5 &&
      nameID !== 6 &&
      nameID !== 16 &&
      nameID !== 17
    ) {
      continue;
    }

    const absStart = stringOffset + offset;
    if (absStart + length > reader.length || length === 0) continue;

    let priority = 0;
    let decoded = '';

    if (platformID === 3 && (encodingID === 1 || encodingID === 10)) {
      decoded = decodeUtf16Be(bytes.subarray(absStart, absStart + length));
      priority = languageID === 0x0409 ? 100 : 80;
    } else if (platformID === 0) {
      decoded = decodeUtf16Be(bytes.subarray(absStart, absStart + length));
      priority = 90;
    } else if (platformID === 1 && encodingID === 0) {
      decoded = decodeMacRoman(bytes.subarray(absStart, absStart + length));
      priority = languageID === 0 ? 70 : 50;
    } else {
      continue;
    }

    if (!decoded) continue;
    const prev = bestByNameId.get(nameID);
    if (!prev || priority > prev.priority) {
      bestByNameId.set(nameID, { priority, value: decoded });
    }
  }

  const get = (id: number): string | null => bestByNameId.get(id)?.value ?? null;
  const typographicFamily = get(16);
  const typographicSubfamily = get(17);
  const fontFamily = typographicFamily ?? get(1) ?? empty.fontFamily;
  const fontSubfamily = typographicSubfamily ?? get(2) ?? empty.fontSubfamily;
  const fullName = get(4) ?? `${fontFamily} ${fontSubfamily}`.trim();
  const postScriptName = get(6) ?? fontFamily.replace(/\s+/g, '');
  const version = get(5);

  return {
    fontFamily,
    fontSubfamily,
    fullName,
    postScriptName,
    typographicFamily,
    typographicSubfamily,
    version,
  };
}

/**
 * Parses cmap (format 12, format 4, or format 0) into a Unicode codepoint -> glyphId map
 * for the requested set of codepoints.
 */
function parseCmapGlyphMap(
  bytes: Uint8Array | undefined,
  codePoints: readonly number[],
): Map<number, number> {
  const result = new Map<number, number>();
  if (!bytes || bytes.byteLength < 4) return result;

  const reader = new BinaryReader(bytes);
  const _version = reader.readUint16();
  const numTables = reader.readUint16();

  interface SubtableCandidate {
    offset: number;
    format: number;
    priority: number;
  }

  const candidates: SubtableCandidate[] = [];
  for (let i = 0; i < numTables; i += 1) {
    if (reader.offset + 8 > reader.length) break;
    const platformID = reader.readUint16();
    const encodingID = reader.readUint16();
    const subtableOffset = reader.readUint32();
    if (subtableOffset + 2 > reader.length) continue;

    const format = reader.getUint16(subtableOffset);
    let priority = 0;

    if (platformID === 3 && encodingID === 10 && format === 12) priority = 100;
    else if (platformID === 0 && encodingID === 4 && format === 12) priority = 95;
    else if (platformID === 3 && encodingID === 1 && format === 4) priority = 90;
    else if (platformID === 0 && encodingID === 3 && format === 4) priority = 85;
    else if (format === 12) priority = 70;
    else if (format === 4) priority = 60;
    else if (format === 0) priority = 20;
    else continue;

    candidates.push({ offset: subtableOffset, format, priority });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const best = candidates[0];
  if (!best) return result;

  if (best.format === 12) {
    reader.seek(best.offset + 12);
    const numGroups = reader.readUint32();
    const groupsStart = reader.offset;

    for (const cp of codePoints) {
      // Binary search sorted Format 12 groups
      let lo = 0;
      let hi = numGroups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const pos = groupsStart + mid * 12;
        if (pos + 12 > reader.length) break;
        const startCharCode = reader.getUint32(pos);
        const endCharCode = reader.getUint32(pos + 4);
        if (cp < startCharCode) {
          hi = mid - 1;
        } else if (cp > endCharCode) {
          lo = mid + 1;
        } else {
          const startGlyphID = reader.getUint32(pos + 8);
          const glyphId = startGlyphID + (cp - startCharCode);
          if (glyphId > 0) {
            result.set(cp, glyphId);
          }
          break;
        }
      }
    }
    return result;
  }

  if (best.format === 4) {
    reader.seek(best.offset + 6);
    const segCountX2 = reader.readUint16();
    const segCount = segCountX2 >>> 1;
    const endCodesOffset = best.offset + 14;
    const startCodesOffset = endCodesOffset + segCountX2 + 2; // +2 for reservedPad
    const idDeltaOffset = startCodesOffset + segCountX2;
    const idRangeOffsetPos = idDeltaOffset + segCountX2;

    if (idRangeOffsetPos + segCountX2 > reader.length) return result;

    for (const cp of codePoints) {
      if (cp > 0xffff) continue;
      // Binary search endCode[]
      let lo = 0;
      let hi = segCount - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const endCode = reader.getUint16(endCodesOffset + mid * 2);
        if (cp > endCode) {
          lo = mid + 1;
        } else {
          const startCode = reader.getUint16(startCodesOffset + mid * 2);
          if (cp < startCode) {
            hi = mid - 1;
          } else {
            const idDelta = reader.getInt16(idDeltaOffset + mid * 2);
            const rangeOffsetCell = idRangeOffsetPos + mid * 2;
            const idRangeOffset = reader.getUint16(rangeOffsetCell);
            let glyphId = 0;
            if (idRangeOffset === 0) {
              glyphId = (cp + idDelta) & 0xffff;
            } else {
              const glyphPos = rangeOffsetCell + idRangeOffset + 2 * (cp - startCode);
              if (glyphPos + 2 <= reader.length) {
                const rawGlyph = reader.getUint16(glyphPos);
                glyphId = rawGlyph === 0 ? 0 : (rawGlyph + idDelta) & 0xffff;
              }
            }
            if (glyphId > 0) {
              result.set(cp, glyphId);
            }
            break;
          }
        }
      }
    }
    return result;
  }

  if (best.format === 0) {
    const glyphArrayOffset = best.offset + 6;
    if (glyphArrayOffset + 256 > reader.length) return result;
    for (const cp of codePoints) {
      if (cp < 256) {
        const glyphId = bytes[glyphArrayOffset + cp]!;
        if (glyphId > 0) {
          result.set(cp, glyphId);
        }
      }
    }
  }

  return result;
}

function parseHmtxAdvanceWidths(
  bytes: Uint8Array | undefined,
  numberOfHMetrics: number,
): Uint16Array {
  if (!bytes || numberOfHMetrics <= 0) return new Uint16Array(0);
  const reader = new BinaryReader(bytes);
  const count = Math.min(numberOfHMetrics, Math.floor(bytes.byteLength / 4));
  const widths = new Uint16Array(count);
  for (let i = 0; i < count; i += 1) {
    widths[i] = reader.getUint16(i * 4);
  }
  return widths;
}

function getAdvanceWidth(widths: Uint16Array, glyphId: number): number | null {
  if (widths.length === 0 || glyphId < 0) return null;
  if (glyphId < widths.length) {
    return widths[glyphId]!;
  }
  // Per OpenType spec: glyphs >= numberOfHMetrics share the last advanceWidth
  return widths[widths.length - 1]!;
}

function computeCharWidthSample(
  cmapBytes: Uint8Array | undefined,
  hmtxBytes: Uint8Array | undefined,
  numberOfHMetrics: number,
  os2: Os2TableMetrics | null,
  unitsPerEm: number,
  charset: CharsetPreset = 'en-es',
): { sample: CharWidthSample; inferredMonospace: boolean } {
  const frequencyTable = CHARSET_FREQUENCY_TABLES[charset];
  const totalCorpusWeight = frequencyTable.reduce((acc, [, w]) => acc + w, 0);
  const codePoints = frequencyTable.map(([ch]) => ch.codePointAt(0)!);
  const cmap = parseCmapGlyphMap(cmapBytes, codePoints);
  const widths = parseHmtxAdvanceWidths(hmtxBytes, numberOfHMetrics);

  let weightedSum = 0;
  let totalWeight = 0;
  let sampleSize = 0;
  let spaceWidth: number | null = null;
  let lowerSum = 0;
  let lowerCount = 0;
  let upperSum = 0;
  let upperCount = 0;
  const distinctAsciiWidths = new Set<number>();

  for (const [ch, weight] of frequencyTable) {
    const cp = ch.codePointAt(0)!;
    const glyphId = cmap.get(cp);
    if (glyphId === undefined) continue;
    const advance = getAdvanceWidth(widths, glyphId);
    if (advance === null || advance <= 0) continue;

    weightedSum += advance * weight;
    totalWeight += weight;
    sampleSize += 1;

    if (ch === ' ') {
      spaceWidth = advance;
    } else if (cp >= 0x61 && cp <= 0x7a) {
      lowerSum += advance;
      lowerCount += 1;
      distinctAsciiWidths.add(advance);
    } else if (cp >= 0x41 && cp <= 0x5a) {
      upperSum += advance;
      upperCount += 1;
      distinctAsciiWidths.add(advance);
    }
  }

  const inferredMonospace =
    lowerCount >= 10 &&
    distinctAsciiWidths.size === 1 &&
    (spaceWidth === null || distinctAsciiWidths.has(spaceWidth));

  const coverageRatio = Math.min(1, totalCorpusWeight > 0 ? totalWeight / totalCorpusWeight : 0);
  const cmapMethod: CharWidthSample['method'] =
    charset === 'latin-ext'
      ? 'cmap-hmtx-latin-ext'
      : charset === 'cjk'
        ? 'cmap-hmtx-cjk'
        : 'cmap-hmtx-en-es';

  // Require at least 35% corpus weight coverage (handles Latin subsets and CJK bilingual fonts while rejecting icon fonts)
  if (coverageRatio >= 0.35 && sampleSize >= 10) {
    return {
      sample: {
        charset,
        weightedAvgWidth: Number((weightedSum / totalWeight).toFixed(2)),
        coverage: Number(coverageRatio.toFixed(4)),
        sampleSize,
        method: cmapMethod,
        spaceWidth,
        avgLowerWidth: lowerCount > 0 ? Number((lowerSum / lowerCount).toFixed(2)) : null,
        avgUpperWidth: upperCount > 0 ? Number((upperSum / upperCount).toFixed(2)) : null,
      },
      inferredMonospace,
    };
  }

  if (os2 && os2.xAvgCharWidth > 0) {
    return {
      sample: {
        charset,
        weightedAvgWidth: os2.xAvgCharWidth,
        coverage: Number(coverageRatio.toFixed(4)),
        sampleSize,
        method: 'os2-xAvgCharWidth',
        spaceWidth,
        avgLowerWidth: lowerCount > 0 ? Number((lowerSum / lowerCount).toFixed(2)) : null,
        avgUpperWidth: upperCount > 0 ? Number((upperSum / upperCount).toFixed(2)) : null,
      },
      inferredMonospace,
    };
  }

  return {
    sample: {
      charset,
      weightedAvgWidth: Number((unitsPerEm * 0.45).toFixed(2)),
      coverage: Number(coverageRatio.toFixed(4)),
      sampleSize,
      method: 'unitsPerEm-fallback',
      spaceWidth,
      avgLowerWidth: null,
      avgUpperWidth: null,
    },
    inferredMonospace: false,
  };
}

function resolveFontStyle(
  head: HeadTableMetrics,
  os2: Os2TableMetrics | null,
  subfamily: string,
): FontStyle {
  const lower = subfamily.toLowerCase();
  if (lower.includes('oblique') || lower.includes('slanted')) return 'oblique';
  if (os2 && (os2.fsSelection & 0x0200) !== 0) return 'oblique';
  if (
    lower.includes('italic') ||
    (os2 && (os2.fsSelection & 0x0001) !== 0) ||
    (head.macStyle & 0x0002) !== 0
  ) {
    return 'italic';
  }
  return 'normal';
}

function resolveFontWeight(
  head: HeadTableMetrics,
  os2: Os2TableMetrics | null,
  subfamily: string,
): number {
  if (os2 && os2.usWeightClass >= 100 && os2.usWeightClass <= 1000) {
    return os2.usWeightClass;
  }
  const lower = subfamily.toLowerCase();
  if (lower.includes('thin') || lower.includes('hairline')) return 100;
  if (lower.includes('extralight') || lower.includes('ultralight')) return 200;
  if (lower.includes('light')) return 300;
  if (lower.includes('medium')) return 500;
  if (lower.includes('semibold') || lower.includes('demibold')) return 600;
  if (lower.includes('extrabold') || lower.includes('ultrabold')) return 800;
  if (lower.includes('black') || lower.includes('heavy')) return 900;
  if (lower.includes('bold') || (head.macStyle & 0x0001) !== 0) return 700;
  return 400;
}

function classifyFontCategory(
  family: string,
  os2: Os2TableMetrics | null,
  isMonospace: boolean,
): 'sans-serif' | 'serif' | 'monospace' {
  if (isMonospace) return 'monospace';

  const lower = family.toLowerCase();
  if (/\b(mono|code|courier|consolas|menlo|fira code|jetbrains)\b/.test(lower)) {
    return 'monospace';
  }
  if (
    /\b(sans|grotesk|grotesque|gothic|helvetica|arial|inter|roboto|verdana|geologica|manrope|dm sans|work sans|plus jakarta)\b/.test(
      lower,
    )
  ) {
    return 'sans-serif';
  }
  if (
    /\b(serif|garamond|baskerville|antiqua|times|georgia|caslon|bodoni|didot|palatino|merriweather|playfair|lora|sentinel|cambria|slab|instrument serif|editorial)\b/.test(
      lower,
    )
  ) {
    return 'serif';
  }

  if (os2) {
    // IBM sFamilyClass high byte: 1..7 = Serif / Slab Serif, 8 = Sans Serif
    const familyClass = (os2.sFamilyClass >>> 8) & 0xff;
    if (familyClass >= 1 && familyClass <= 7) return 'serif';
    if (familyClass === 8) return 'sans-serif';

    // PANOSE: familyType === 2 (Latin Text), serifStyle 2..10 = Serif, 11..15 = Sans
    const familyType = os2.panose[0] ?? 0;
    const serifStyle = os2.panose[1] ?? 0;
    if (familyType === 2) {
      if (serifStyle >= 2 && serifStyle <= 10) return 'serif';
      if (serifStyle >= 11 && serifStyle <= 15) return 'sans-serif';
    }
  }

  return 'sans-serif';
}

/**
 * Parses a binary font file (.ttf, .otf, .woff, or .woff2) and extracts real OpenType metrics.
 * Runs synchronously in both browsers (over ArrayBuffer/Uint8Array) and Node.js.
 */
export function parseFont(
  input: ArrayBuffer | ArrayBufferView,
  options: ParseFontOptions = {},
): ParsedFontMetrics {
  const bytes = toUint8Array(input);
  const format = detectFontFormat(bytes);
  const charset = resolveCharsetPreset(options.charset);

  let tables: Map<string, Uint8Array>;
  let presentTables: string[];
  let woff2HmtxEntry: ReturnType<typeof decodeWoff2>['tables'] extends Map<string, infer V>
    ? V | undefined
    : never;

  if (format === 'woff2') {
    const decoded = decodeWoff2(bytes, options.decompressBrotli);
    tables = new Map<string, Uint8Array>();
    for (const [tag, entry] of decoded.tables) {
      tables.set(tag, entry.bytes);
    }
    presentTables = decoded.tableOrder;
    woff2HmtxEntry = decoded.tables.get('hmtx');
  } else if (format === 'woff') {
    const extracted = extractWoff1Tables(bytes, options.decompressZlib);
    tables = extracted.tables;
    presentTables = extracted.presentTables;
  } else {
    const extracted = extractSfntTables(bytes, format);
    tables = extracted.tables;
    presentTables = extracted.presentTables;
  }

  const headBytes = tables.get('head');
  if (!headBytes) {
    throw new TipoError('MISSING_TABLE', 'Font is missing required "head" table');
  }
  const hheaBytes = tables.get('hhea');
  if (!hheaBytes) {
    throw new TipoError('MISSING_TABLE', 'Font is missing required "hhea" table');
  }

  const head = parseHead(headBytes);
  const hhea = parseHhea(hheaBytes);
  const numGlyphs = parseMaxp(tables.get('maxp'), hhea.numberOfHMetrics);
  const os2 = parseOs2(tables.get('OS/2'));
  const name = parseName(tables.get('name'));
  const isFixedPitch = parsePostFixedPitch(tables.get('post'));
  const fvar = parseFvar(tables.get('fvar'));
  const variable = buildVariableFontMetrics(fvar);

  let hmtxBytes = tables.get('hmtx');
  if (format === 'woff2' && woff2HmtxEntry) {
    hmtxBytes = normalizeWoff2Hmtx(woff2HmtxEntry, hhea.numberOfHMetrics);
  }

  const { sample: charWidthSample, inferredMonospace } = computeCharWidthSample(
    tables.get('cmap'),
    hmtxBytes,
    hhea.numberOfHMetrics,
    os2,
    head.unitsPerEm,
    charset,
  );

  // Per CSS Fonts Level 4 / Capsize / Next.js font-fallbacks:
  // Respect OS/2 USE_TYPO_METRICS (bit 7 of fsSelection) when set; otherwise use hhea.
  const useTypoMetrics =
    os2 !== null &&
    (os2.fsSelection & 0x0080) !== 0 &&
    os2.sTypoAscender > 0;

  const ascent = useTypoMetrics ? os2!.sTypoAscender : hhea.ascender;
  const rawDescent = useTypoMetrics ? os2!.sTypoDescender : hhea.descender;
  const descent = rawDescent > 0 ? -rawDescent : rawDescent;
  const rawLineGap = useTypoMetrics ? os2!.sTypoLineGap : hhea.lineGap;
  const lineGap = Math.max(0, rawLineGap);

  const isMonospace =
    isFixedPitch ||
    (os2 !== null && os2.panose[3] === 9) ||
    inferredMonospace;

  const weight = resolveFontWeight(head, os2, name.fontSubfamily);
  const style = resolveFontStyle(head, os2, name.fontSubfamily);
  const category = classifyFontCategory(name.fontFamily, os2, isMonospace);

  return {
    format,
    charset,
    family: name.fontFamily,
    subfamily: name.fontSubfamily,
    fullName: name.fullName,
    postScriptName: name.postScriptName,
    weight,
    style,
    category,
    isMonospace,
    unitsPerEm: head.unitsPerEm,
    ascent,
    descent,
    lineGap,
    verticalMetricsSource: useTypoMetrics ? 'os2-typo' : 'hhea',
    capHeight: os2?.sCapHeight ?? null,
    xHeight: os2?.sxHeight ?? null,
    xAvgCharWidth: os2?.xAvgCharWidth ?? null,
    weightedAvgCharWidth: charWidthSample.weightedAvgWidth,
    charWidthSample,
    variable,
    tables: {
      head,
      hhea,
      os2,
      name,
      fvar,
      numGlyphs,
      isFixedPitch,
      presentTables,
    },
  };
}

/**
 * Analyzes a binary font buffer (.ttf, .otf, .woff, or .woff2) and extracts real OpenType
 * metrics, variation axes (`fvar`), and charset-weighted advance widths.
 * Alias for `parseFont`.
 */
export function analyzeFontBuffer(
  input: ArrayBuffer | ArrayBufferView,
  options: ParseFontOptions = {},
): ParsedFontMetrics {
  return parseFont(input, options);
}
