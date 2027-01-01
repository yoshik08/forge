// Keeps only the body and eyes in an avatar file. Run after build_avatar.py:
//   node tools/avatar/strip.mjs public/avatar/male.bin public/avatar/female.bin
import { readFileSync, writeFileSync } from 'node:fs';
const T = { int16: Int16Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array };
for (const file of process.argv.slice(2)) {
  const src = readFileSync(file), b = src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength), n = new DataView(b).getUint32(4, true);
  const h = JSON.parse(Buffer.from(b, 8, n).toString()), arr = (k) => { const [o, size, t] = h.arrays[k]; return new T[t](b, 8 + n + o, size); };
  const groups = h.groups.filter(([g]) => g === 'body' || g === 'eyes'), end = Math.max(...groups.map(([, s, c]) => s + c));
  const index = arr('index').slice(0, end), count = index.reduce((m, i) => Math.max(m, i), 0) + 1, parts = [], arrays = {};
  let off = 0;
  for (const [k, [, , type, width]] of Object.entries(h.arrays)) {
    const a = k === 'index' ? index : arr(k).slice(0, count * width), raw = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc((4 - (raw.length % 4)) % 4);
    arrays[k] = [off, a.length, type, width]; parts.push(raw, pad); off += raw.length + pad.length;
  }
  let head = Buffer.from(JSON.stringify({ ...h, count, groups, arrays })); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, ' ')]);
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  writeFileSync(file, Buffer.concat([Buffer.from('FRGA'), len, head, ...parts]));
  console.log(file, `${h.count} -> ${count} vertices, ${src.length} -> ${8 + head.length + off} bytes`);
}
