// Step 2 of 2 — meshopt-encode the mesh dumped by gen.py into assets/3d/logo.dqm
//   npm i meshoptimizer@0.22
//   python3 gen.py ../../assets/img/logo.png /tmp/logo.bin 2.0 50000 0.9
//   node encode.mjs /tmp/logo.bin ../../assets/3d/logo.dqm 12 12
import fs from 'fs';
import { MeshoptEncoder } from 'meshoptimizer';
const [prefix, out, pbits = "14", nbits = "12"] = process.argv.slice(2);
const QMAX = (1 << (Number(pbits) - 1)) - 1;
function readNpy(path) {
  const b = fs.readFileSync(path);
  const hlen = b.readUInt16LE(8);
  const header = b.slice(10, 10 + hlen).toString();
  const shape = header.match(/'shape': \(([^)]*)\)/)[1].split(',').filter(Boolean).map(Number);
  const descr = header.match(/'descr': '([^']+)'/)[1];
  if (/'fortran_order': True/.test(header)) throw new Error('fortran order npy');
  const data = b.slice(10 + hlen);
  const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const arr = descr === '<f4' ? new Float32Array(ab) : new Uint32Array(ab);
  return { arr, shape };
}
await MeshoptEncoder.ready;
const P = readNpy(prefix + '.pos.npy'), N = readNpy(prefix + '.nor.npy'), F = readNpy(prefix + '.idx.npy');
const nv = P.shape[0], nf = F.shape[0];
const indices = new Uint32Array(F.arr);
// optimise triangle order (vertex cache) + vertex order (fetch locality)
const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, false);
const pos = new Float32Array(unique * 3), nor = new Float32Array(unique * 4);
for (let i = 0; i < nv; i++) {
  const j = remap[i]; if (j === 0xffffffff) continue;
  pos.set(P.arr.subarray(i * 3, i * 3 + 3), j * 3);
  nor.set(N.arr.subarray(i * 3, i * 3 + 3), j * 4); nor[j * 4 + 3] = 0;
}
// quantise positions to int16 against the per-axis extent
const ext = [0, 0, 0];
for (let i = 0; i < unique; i++) for (let k = 0; k < 3; k++) ext[k] = Math.max(ext[k], Math.abs(pos[i * 3 + k]));
const qp = new Int16Array(unique * 4);
for (let i = 0; i < unique; i++) for (let k = 0; k < 3; k++) qp[i * 4 + k] = Math.round((pos[i * 3 + k] / ext[k]) * QMAX);
const posEnc = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(qp.buffer), unique, 8);
const norOct = MeshoptEncoder.encodeFilterOct(nor, unique, 8, Number(nbits));       // 16-bit octahedral normals
const norEnc = MeshoptEncoder.encodeVertexBuffer(norOct, unique, 8);
const idxEnc = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer), nf * 3, 4);
const head = Buffer.alloc(40);
head.write('DQ3M', 0, 'ascii');
head.writeUInt32LE(QMAX, 4); head.writeUInt32LE(unique, 8); head.writeUInt32LE(nf, 12);
head.writeFloatLE(ext[0], 16); head.writeFloatLE(ext[1], 20); head.writeFloatLE(ext[2], 24);
head.writeUInt32LE(posEnc.length, 28); head.writeUInt32LE(norEnc.length, 32); head.writeUInt32LE(idxEnc.length, 36);
fs.writeFileSync(out, Buffer.concat([head, Buffer.from(posEnc), Buffer.from(norEnc), Buffer.from(idxEnc)]));
console.log('verts', unique, 'tris', nf, 'pos', posEnc.length, 'nor', norEnc.length, 'idx', idxEnc.length, 'total', fs.statSync(out).size);
