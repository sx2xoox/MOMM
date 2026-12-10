/**
 * 구운 소리에 입히는 잔향. 지연선 여덟 줄이 서로에게 되먹인다(FDN).
 * 울음, 징, 우두머리 소리처럼 넓은 자리에 퍼져야 하는 것에만 쓴다.
 */
import type { Space } from '../recipe';

const LENS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const DIFF = [225, 556, 441, 341];

/** l, r 에 잔향을 더한다. 들어온 길이 그대로 쓴다(꼬리 자리는 부르는 쪽이 비워 둔다) */
export function applySpace(l: Float32Array, r: Float32Array, space: Space, sr: number): void {
  const n = l.length;
  const size = (space.size ?? 1) * (sr / 44100);
  const damp = Math.max(0, Math.min(0.95, space.damp ?? 0.35));
  const pre = Math.max(0, Math.round((space.pre ?? 0) * sr));
  const lines: Float32Array[] = [];
  const gains: number[] = [];
  const idx: number[] = [];
  const lpState = new Float32Array(8);
  for (let k = 0; k < 8; k++) {
    const len = Math.max(8, Math.round(LENS[k]! * size));
    lines.push(new Float32Array(len));
    gains.push(Math.pow(10, (-3 * len) / (sr * Math.max(0.05, space.time))));
    idx.push(0);
  }
  // 앞단: 전역통과 넷으로 소리를 흩는다(잔향의 첫머리가 또렷한 메아리로 들리지 않게)
  const dLines = DIFF.map((d) => new Float32Array(Math.max(4, Math.round(d * size))));
  const dIdx = [0, 0, 0, 0];
  const preBuf = pre > 0 ? new Float32Array(pre) : null;
  let preIdx = 0;
  const mix = space.mix;
  const v = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    let x = (l[i]! + r[i]!) * 0.5;
    if (preBuf) {
      const delayed = preBuf[preIdx]!;
      preBuf[preIdx] = x;
      preIdx = (preIdx + 1) % pre;
      x = delayed;
    }
    for (let d = 0; d < 4; d++) {
      const line = dLines[d]!;
      const j = dIdx[d]!;
      const buffered = line[j]!;
      const y = buffered - 0.6 * x;
      line[j] = x + 0.6 * y;
      dIdx[d] = (j + 1) % line.length;
      x = y;
    }
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const o = lines[k]![idx[k]!]!;
      // 높은 소리가 먼저 죽는다
      lpState[k] = o + (lpState[k]! - o) * damp;
      v[k] = lpState[k]!;
      sum += v[k]!;
    }
    // Householder: 모두의 합을 덜어 서로 섞는다
    const h = sum * 0.25;
    for (let k = 0; k < 8; k++) {
      const line = lines[k]!;
      line[idx[k]!] = x + (v[k]! - h) * gains[k]!;
      idx[k] = (idx[k]! + 1) % line.length;
    }
    const wl = v[0]! - v[2]! + v[4]! - v[6]!;
    const wr = v[1]! - v[3]! + v[5]! - v[7]!;
    l[i] = l[i]! + wl * mix * 0.5;
    r[i] = r[i]! + wr * mix * 0.5;
  }
}
