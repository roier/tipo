import { TipoError } from './types.js';

/**
 * Lightweight bounds-checked big-endian binary reader over Uint8Array / DataView.
 * Pure TypeScript, zero Node dependencies — runs identically in browsers and Node.js.
 */
export class BinaryReader {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  readonly length: number;
  offset: number;

  constructor(input: ArrayBuffer | ArrayBufferView, byteOffset = 0, byteLength?: number) {
    if (input instanceof ArrayBuffer) {
      const len = byteLength ?? input.byteLength - byteOffset;
      this.bytes = new Uint8Array(input, byteOffset, len);
      this.view = new DataView(input, byteOffset, len);
    } else {
      const baseOffset = input.byteOffset + byteOffset;
      const len = byteLength ?? input.byteLength - byteOffset;
      this.bytes = new Uint8Array(input.buffer, baseOffset, len);
      this.view = new DataView(input.buffer, baseOffset, len);
    }
    this.length = this.bytes.byteLength;
    this.offset = 0;
  }

  ensureAvailable(byteCount: number, at = this.offset): void {
    if (at < 0 || byteCount < 0 || at + byteCount > this.length) {
      throw new TipoError(
        'CORRUPT_TABLE',
        `Unexpected end of font binary at offset ${at} (needed ${byteCount} bytes, total ${this.length})`,
      );
    }
  }

  seek(position: number): void {
    if (position < 0 || position > this.length) {
      throw new TipoError(
        'CORRUPT_TABLE',
        `Seek out of bounds: ${position} (length ${this.length})`,
      );
    }
    this.offset = position;
  }

  skip(bytes: number): void {
    this.seek(this.offset + bytes);
  }

  readUint8(): number {
    this.ensureAvailable(1);
    const val = this.view.getUint8(this.offset);
    this.offset += 1;
    return val;
  }

  readInt8(): number {
    this.ensureAvailable(1);
    const val = this.view.getInt8(this.offset);
    this.offset += 1;
    return val;
  }

  readUint16(): number {
    this.ensureAvailable(2);
    const val = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return val;
  }

  readInt16(): number {
    this.ensureAvailable(2);
    const val = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return val;
  }

  readUint32(): number {
    this.ensureAvailable(4);
    const val = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return val;
  }

  readInt32(): number {
    this.ensureAvailable(4);
    const val = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return val;
  }

  readTag(): string {
    this.ensureAvailable(4);
    const b0 = this.bytes[this.offset]!;
    const b1 = this.bytes[this.offset + 1]!;
    const b2 = this.bytes[this.offset + 2]!;
    const b3 = this.bytes[this.offset + 3]!;
    this.offset += 4;
    return String.fromCharCode(b0, b1, b2, b3);
  }

  readBytes(count: number): Uint8Array {
    this.ensureAvailable(count);
    const slice = this.bytes.subarray(this.offset, this.offset + count);
    this.offset += count;
    return slice;
  }

  getUint16(at: number): number {
    this.ensureAvailable(2, at);
    return this.view.getUint16(at, false);
  }

  getInt16(at: number): number {
    this.ensureAvailable(2, at);
    return this.view.getInt16(at, false);
  }

  getUint32(at: number): number {
    this.ensureAvailable(4, at);
    return this.view.getUint32(at, false);
  }

  slice(start: number, length: number): Uint8Array {
    this.ensureAvailable(length, start);
    return this.bytes.subarray(start, start + length);
  }
}

export function toUint8Array(input: ArrayBuffer | ArrayBufferView): Uint8Array {
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
}
