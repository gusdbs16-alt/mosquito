import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadBody } from '../src/core/body';

const raw = gunzipSync(readFileSync(new URL('../src/assets/human/field.bin', import.meta.url)));
loadBody(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
