/**
 * Lightweight bounds-checked big-endian binary reader over Uint8Array / DataView.
 * Pure TypeScript, zero Node dependencies — runs identically in browsers and Node.js.
 */
export declare class BinaryReader {
    readonly bytes: Uint8Array;
    readonly view: DataView;
    readonly length: number;
    offset: number;
    constructor(input: ArrayBuffer | ArrayBufferView, byteOffset?: number, byteLength?: number);
    ensureAvailable(byteCount: number, at?: number): void;
    seek(position: number): void;
    skip(bytes: number): void;
    readUint8(): number;
    readInt8(): number;
    readUint16(): number;
    readInt16(): number;
    readUint32(): number;
    readInt32(): number;
    readTag(): string;
    readBytes(count: number): Uint8Array;
    getUint16(at: number): number;
    getInt16(at: number): number;
    getUint32(at: number): number;
    slice(start: number, length: number): Uint8Array;
}
export declare function toUint8Array(input: ArrayBuffer | ArrayBufferView): Uint8Array;
