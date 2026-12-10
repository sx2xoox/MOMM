/**
 * sfnt(TrueType/OpenType) 의 cmap 표를 읽어 글꼴이 가진 글자(코드포인트)를 모은다.
 * 부분집합을 만들 때 "이 글꼴에 없는 글자"를 가려내려고 쓴다. 형식 4 와 12 만 읽는다(그 밖은 쓰이지 않는다).
 */

/** @param {Uint8Array} sfnt @returns {Set<number>} */
export function readCodepoints(sfnt) {
  const dv = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const numTables = dv.getUint16(4);
  let cmapOff = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(dv.getUint8(rec), dv.getUint8(rec + 1), dv.getUint8(rec + 2), dv.getUint8(rec + 3));
    if (tag === 'cmap') cmapOff = dv.getUint32(rec + 8);
  }
  const out = new Set();
  if (cmapOff < 0) return out;

  const nSub = dv.getUint16(cmapOff + 2);
  for (let i = 0; i < nSub; i++) {
    const rec = cmapOff + 4 + i * 8;
    const sub = cmapOff + dv.getUint32(rec + 4);
    const format = dv.getUint16(sub);
    if (format === 4) {
      const segX2 = dv.getUint16(sub + 6);
      const endAt = sub + 14;
      const startAt = endAt + segX2 + 2;
      const deltaAt = startAt + segX2;
      const rangeAt = deltaAt + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = dv.getUint16(endAt + s);
        const start = dv.getUint16(startAt + s);
        const delta = dv.getInt16(deltaAt + s);
        const rangeOff = dv.getUint16(rangeAt + s);
        if (start === 0xffff) continue;
        for (let c = start; c <= end; c++) {
          let gid;
          if (rangeOff === 0) gid = (c + delta) & 0xffff;
          else {
            const at = rangeAt + s + rangeOff + (c - start) * 2;
            gid = dv.getUint16(at);
            if (gid !== 0) gid = (gid + delta) & 0xffff;
          }
          if (gid !== 0) out.add(c);
        }
      }
    } else if (format === 12) {
      const nGroups = dv.getUint32(sub + 12);
      for (let g = 0; g < nGroups; g++) {
        const at = sub + 16 + g * 12;
        const start = dv.getUint32(at);
        const end = dv.getUint32(at + 4);
        for (let c = start; c <= end; c++) out.add(c);
      }
    }
  }
  return out;
}
