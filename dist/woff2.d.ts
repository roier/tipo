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
/**
 * Decodes a WOFF 2.0 container into its individual OpenType table slices.
 * Uses pure-JS Brotli decompression (compatible with both browsers and Node.js).
 */
export declare function decodeWoff2(bytes: Uint8Array, customDecompress?: (data: Uint8Array) => Uint8Array): DecodedWoff2;
/**
 * Normalizes a WOFF2 hmtx table into standard SFNT hmtx layout (advanceWidth + lsb pairs).
 * Handles both transform version 0 (raw SFNT hmtx) and transform version 1 (lsb omitted).
 */
export declare function normalizeWoff2Hmtx(entry: Woff2TableEntry, numberOfHMetrics: number): Uint8Array;
