// Container used for every world file: deflated [u32 jsonLength][json][buffers]. Buffers are meshopt-coded or raw.
import { unzlibSync } from 'fflate';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
const T = { i16: Int16Array, i8: Int8Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array };
export async function openFile(bytes, only) {
  await MeshoptDecoder.ready;
  const b = unzlibSync(bytes), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), at = 4 + n, buf = {};
  for (const [k, e] of Object.entries(head.buffers)) {
    if (only && !only.includes(k)) continue;
    const src = b.subarray(at + e.off, at + e.off + e.len), A = T[e.t];
    if (e.k === 'raw') { buf[k] = new A(src.slice().buffer); continue; }
    const out = new Uint8Array(e.n * e.s);
    if (e.k === 'v') MeshoptDecoder.decodeVertexBuffer(out, e.n, e.s, src); else MeshoptDecoder.decodeIndexBuffer(out, e.n, e.s, src);
    buf[k] = new A(out.buffer);
  }
  return { ...head.data, buf };
}

/** The packed files travel as text (a list of base64 pieces), so that every host serves them. */
export async function fetchPacked(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); const l = await r.json(), parts = l.map((t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0))), o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; }
