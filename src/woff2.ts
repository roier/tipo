import { decompress as brotliDecompress } from 'brotli/decompress';
import { BinaryReader } from './reader.js';
import { TipoError } from './types.js';

/**
 * W3C WOFF File Format 2.0 — Table 1: Known Table Tags (indices 0..62).
 */
const WOFF2_KNOWN_TAGS: readonly string[] = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post',
  'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea',
  'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar',
  'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
  'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop',
  'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
];

const TAG_TTCF = 0x74746366; // 'ttcf'

export interface Woff2TableEntry {
  tag: string;
  transformVersion: number;
  origLength: number;
  transformLength: number | null;
  bytes: Uint8Array;
}

export interface DecodedWoff2 {
  flavor: number;
  tables: Map<string, Woff2TableEntry>;
  tableOrder: string[];
}

function readUIntBase128(reader: BinaryReader): number {
  let accum = 0;
  for (let i = 0; i < 5; i += 1) {
    const byte = reader.readUint8();
    // Leading zero bytes are invalid per WOFF 2.0 spec §3
    if (i === 0 && byte === 0x80) {
      throw new TipoError('CORRUPT_HEADER', 'Invalid WOFF2 UIntBase128 leading zero');
    }
    if ((accum & 0xfe000000) !== 0) {
      throw new TipoError('CORRUPT_HEADER', 'WOFF2 UIntBase128 overflow');
    }
    accum = (accum << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      return accum >>> 0;
    }
  }
  throw new TipoError('CORRUPT_HEADER', 'WOFF2 UIntBase128 exceeded 5 bytes');
}

function read255UInt16(reader: BinaryReader): number {
  const code = reader.readUint8();
  if (code === 253) {
    return reader.readUint16();
  }
  if (code === 254) {
    return reader.readUint8() + 253 * 2;
  }
  if (code === 255) {
    return reader.readUint8() + 253;
  }
  return code;
}

/**
 * Decodes a WOFF 2.0 container into its individual OpenType table slices.
 * Uses pure-JS Brotli decompression (compatible with both browsers and Node.js).
 */
export function decodeWoff2(
  bytes: Uint8Array,
  customDecompress?: (data: Uint8Array) => Uint8Array,
): DecodedWoff2 {
  const reader = new BinaryReader(bytes);
  if (reader.length < 48) {
    throw new TipoError('CORRUPT_HEADER', 'WOFF2 file is shorter than 48-byte header');
  }

  const signature = reader.readTag();
  if (signature !== 'wOF2') {
    throw new TipoError('CORRUPT_HEADER', `Expected WOFF2 signature "wOF2", got "${signature}"`);
  }

  const flavor = reader.readUint32();
  const declaredLength = reader.readUint32();
  const numTables = reader.readUint16();
  const reserved = reader.readUint16();
  const _totalSfntSize = reader.readUint32();
  const totalCompressedSize = reader.readUint32();
  // Skip majorVersion(2), minorVersion(2), metaOffset(4), metaLength(4), metaOrigLength(4), privOffset(4), privLength(4)
  reader.skip(24);

  if (reserved !== 0) {
    throw new TipoError('CORRUPT_HEADER', `WOFF2 reserved header field must be 0 (got ${reserved})`);
  }
  if (declaredLength > bytes.byteLength) {
    throw new TipoError(
      'CORRUPT_HEADER',
      `WOFF2 header declares ${declaredLength} bytes but buffer has ${bytes.byteLength} bytes`,
    );
  }
  if (numTables === 0) {
    throw new TipoError('CORRUPT_HEADER', 'WOFF2 font contains 0 tables');
  }

  interface RawDirEntry {
    tag: string;
    transformVersion: number;
    origLength: number;
    transformLength: number | null;
    streamLength: number;
  }

  const directory: RawDirEntry[] = [];
  for (let i = 0; i < numTables; i += 1) {
    const flags = reader.readUint8();
    const tagIndex = flags & 0x3f;
    const transformVersion = (flags >>> 6) & 0x03;

    let tag: string;
    if (tagIndex === 63) {
      tag = reader.readTag();
    } else {
      const known = WOFF2_KNOWN_TAGS[tagIndex];
      if (!known) {
        throw new TipoError('CORRUPT_HEADER', `Unknown WOFF2 table tag index ${tagIndex}`);
      }
      tag = known;
    }

    const origLength = readUIntBase128(reader);
    const isGlyfOrLoca = tag === 'glyf' || tag === 'loca';
    const hasTransformLength = isGlyfOrLoca
      ? transformVersion === 0
      : transformVersion !== 0;

    const transformLength = hasTransformLength ? readUIntBase128(reader) : null;
    const streamLength = transformLength ?? origLength;

    directory.push({
      tag,
      transformVersion,
      origLength,
      transformLength,
      streamLength,
    });
  }

  // Optional WOFF2 Collection Header when flavor is 'ttcf'
  let firstFontTableIndices: Set<number> | null = null;
  if (flavor === TAG_TTCF) {
    const _collectionVersion = reader.readUint32();
    const numFonts = read255UInt16(reader);
    for (let f = 0; f < numFonts; f += 1) {
      const fontNumTables = read255UInt16(reader);
      const _fontFlavor = reader.readUint32();
      const indices = new Set<number>();
      for (let t = 0; t < fontNumTables; t += 1) {
        indices.add(read255UInt16(reader));
      }
      if (f === 0) {
        firstFontTableIndices = indices;
      }
    }
  }

  const compressedData = reader.readBytes(totalCompressedSize);
  let decompressed: Uint8Array;
  try {
    const decoder = customDecompress ?? ((data: Uint8Array) => brotliDecompress(data));
    decompressed = decoder(compressedData);
  } catch (err) {
    throw new TipoError(
      'DECOMPRESSION_FAILED',
      `Failed to Brotli-decompress WOFF2 table stream: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }

  const tables = new Map<string, Woff2TableEntry>();
  const tableOrder: string[] = [];
  let cursor = 0;

  for (let i = 0; i < directory.length; i += 1) {
    const entry = directory[i]!;
    if (cursor + entry.streamLength > decompressed.byteLength) {
      throw new TipoError(
        'CORRUPT_TABLE',
        `WOFF2 decompressed stream truncated while slicing table "${entry.tag}" (need ${entry.streamLength} bytes at ${cursor}, total ${decompressed.byteLength})`,
      );
    }
    const slice = decompressed.subarray(cursor, cursor + entry.streamLength);
    cursor += entry.streamLength;

    if (firstFontTableIndices && !firstFontTableIndices.has(i)) {
      continue;
    }

    tables.set(entry.tag, {
      tag: entry.tag,
      transformVersion: entry.transformVersion,
      origLength: entry.origLength,
      transformLength: entry.transformLength,
      bytes: slice,
    });
    tableOrder.push(entry.tag);
  }

  return { flavor, tables, tableOrder };
}

/**
 * Normalizes a WOFF2 hmtx table into standard SFNT hmtx layout (advanceWidth + lsb pairs).
 * Handles both transform version 0 (raw SFNT hmtx) and transform version 1 (lsb omitted).
 */
export function normalizeWoff2Hmtx(
  entry: Woff2TableEntry,
  numberOfHMetrics: number,
): Uint8Array {
  if (entry.transformVersion === 0) {
    return entry.bytes;
  }

  if (entry.transformVersion !== 1) {
    throw new TipoError(
      'CORRUPT_TABLE',
      `Unsupported WOFF2 hmtx transform version ${entry.transformVersion}`,
    );
  }

  // W3C WOFF 2.0 §5.4: Transformed hmtx table format:
  //   UInt8  flags (bit 0: proportional lsb omitted, bit 1: monospace lsb omitted)
  //   UInt16 advanceWidth[numberOfHMetrics]
  //   Int16  lsb[...] (optional, not required for advanceWidth metrics)
  const src = new BinaryReader(entry.bytes);
  const _flags = src.readUint8();
  const out = new Uint8Array(numberOfHMetrics * 4);
  const outView = new DataView(out.buffer);

  for (let i = 0; i < numberOfHMetrics; i += 1) {
    const advanceWidth = src.readUint16();
    outView.setUint16(i * 4, advanceWidth, false);
    outView.setInt16(i * 4 + 2, 0, false);
  }

  return out;
}
