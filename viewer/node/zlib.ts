// The two functions src/ takes from node:zlib, for the browser. scripts/bundle-viewer.ts
// puts this file in node:zlib's place.

import { inflateSync } from 'fflate';
import { decompress } from 'fzstd';
import { Buffer } from './buffer.ts';

const bufferOf = (bytes: Uint8Array) => Buffer.from(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);

export const zstdDecompressSync = (data: Uint8Array) => bufferOf(decompress(data));
export const inflateRawSync = (data: Uint8Array) => bufferOf(inflateSync(data));
