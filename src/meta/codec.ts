/**
 * 저장을 한 줄 글로 내보내고 다시 읽는다.
 *
 *   CD1.<몸통>.<검사값>
 *   몸통 = base64url( LZW( UTF-8( JSON ) ) )
 *
 * 검사값은 옮겨 적다 깨진 글과 손댄 글을 걸러낸다. 암호는 아니다.
 */
import { hashString } from '@/core/rng';

/** 글의 꼴이 바뀌면 올린다 (저장 데이터의 판과는 별개) */
export const CODE_FORMAT = 1;
const HEAD = 'CD';

/** 풀었을 때 이보다 크면 받지 않는다 */
const MAX_BYTES = 8 * 1024 * 1024;

// ── base64url ────────────────────────────────────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_BACK = new Int8Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) B64_BACK[B64.charCodeAt(i)] = i;

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const v = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += B64[v >> 18]! + B64[(v >> 12) & 63]! + B64[(v >> 6) & 63]! + B64[v & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const v = bytes[i]! << 16;
    out += B64[v >> 18]! + B64[(v >> 12) & 63]!;
  } else if (rest === 2) {
    const v = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += B64[v >> 18]! + B64[(v >> 12) & 63]! + B64[(v >> 6) & 63]!;
  }
  return out;
}

/** 틀린 글자가 있으면 던진다 */
export function fromBase64Url(text: string): Uint8Array {
  if (text.length % 4 === 1) throw new Error('base64: length');
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const v = c < 128 ? B64_BACK[c]! : -1;
    if (v < 0) throw new Error('base64: char');
    acc = ((acc << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  return out;
}

// ── LZW ──────────────────────────────────────────────────────────────────────
// 바이트 단위, 부호 폭은 8비트에서 16비트까지 늘어난다. 사전이 다 차면 더 넣지 않는다.
// 폭은 "지금까지 나온 부호의 수"로만 정한다 — 쓰는 쪽과 읽는 쪽이 같은 수를 세므로 어긋날 수 없다.

const DICT_MAX = 1 << 16;

/** i 번째(0부터) 부호의 폭. 그때 나올 수 있는 가장 큰 값은 255 + i */
const widthAt = (i: number): number => 32 - Math.clz32(Math.min(DICT_MAX - 1, 255 + i));

export function lzwPack(input: Uint8Array): Uint8Array {
  if (input.length === 0) return new Uint8Array(0);
  const dict = new Map<number, number>();
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  let emitted = 0;
  const emit = (code: number): void => {
    const width = widthAt(emitted);
    acc = (acc << width) | code;
    bits += width;
    while (bits >= 8) {
      bits -= 8;
      out.push((acc >>> bits) & 0xff);
    }
    acc &= (1 << bits) - 1;
    // emitted 번째 부호를 낸 뒤에 사전 256 + emitted 번이 생긴다
    emitted++;
  };

  let w = input[0]!;
  for (let i = 1; i < input.length; i++) {
    const c = input[i]!;
    const key = w * 256 + c;
    const known = dict.get(key);
    if (known !== undefined) {
      w = known;
      continue;
    }
    const next = 256 + emitted;
    emit(w);
    if (next < DICT_MAX) dict.set(key, next);
    w = c;
  }
  emit(w);
  if (bits > 0) out.push((acc << (8 - bits)) & 0xff);
  return Uint8Array.from(out);
}

/** 틀린 부호가 있거나 너무 크면 던진다 */
export function lzwUnpack(input: Uint8Array, maxBytes = MAX_BYTES): Uint8Array {
  const prefix = new Uint16Array(DICT_MAX);
  const last = new Uint8Array(DICT_MAX);
  const first = new Uint8Array(DICT_MAX);
  const length = new Uint32Array(DICT_MAX);
  for (let i = 0; i < 256; i++) {
    last[i] = i;
    first[i] = i;
    length[i] = 1;
  }

  let out = new Uint8Array(Math.max(256, input.length * 4));
  let size = 0;
  const write = (code: number): void => {
    const len = length[code]!;
    if (size + len > maxBytes) throw new Error('lzw: too large');
    if (size + len > out.length) {
      const grown = new Uint8Array(Math.max(out.length * 2, size + len));
      grown.set(out.subarray(0, size));
      out = grown;
    }
    let at = size + len - 1;
    let c = code;
    while (at > size) {
      out[at--] = last[c]!;
      c = prefix[c]!;
    }
    out[at] = last[c]!;
    size += len;
  };

  let acc = 0;
  let bits = 0;
  let pos = 0;
  let read = 0;
  let prev = -1;
  for (;;) {
    const width = widthAt(read);
    while (bits < width && pos < input.length) {
      acc = ((acc << 8) | input[pos++]!) >>> 0;
      bits += 8;
    }
    if (bits < width) break;
    bits -= width;
    const code = (acc >>> bits) & ((1 << width) - 1);
    acc &= (1 << bits) - 1;

    if (prev < 0) {
      if (code > 255) throw new Error('lzw: first code');
      write(code);
    } else {
      // 이번에 사전에 들어갈 자리. 쓰는 쪽보다 한 걸음 늦다
      const slot = 255 + read;
      const fresh = slot < DICT_MAX;
      let head: number;
      if (code < slot || code < 256) {
        if (code >= 256 && length[code] === 0) throw new Error('lzw: unknown code');
        head = first[code]!;
      } else if (code === slot && fresh) {
        // 방금 만들어질 낱말을 곧바로 가리키는 경우: prev + prev 의 첫 글자
        head = first[prev]!;
      } else {
        throw new Error('lzw: bad code');
      }
      if (fresh) {
        prefix[slot] = prev;
        last[slot] = head;
        first[slot] = first[prev]!;
        length[slot] = length[prev]! + 1;
      }
      write(code);
    }
    prev = code;
    read++;
  }
  return out.slice(0, size);
}

// ── 검사값 ───────────────────────────────────────────────────────────────────

const SALT = 'cheotdak:';

/** 몸통 글의 검사값. 서로 다른 해시 둘을 이어 붙인다 (36진 14자) */
export function checksum(payload: string): string {
  const a = hashString(SALT + payload);
  let b = 5381;
  for (let i = payload.length - 1; i >= 0; i--) b = (Math.imul(b, 33) ^ payload.charCodeAt(i)) >>> 0;
  b = (b ^ Math.imul(a, 0x9e3779b1)) >>> 0;
  return a.toString(36).padStart(7, '0') + b.toString(36).padStart(7, '0');
}

// ── 글 ───────────────────────────────────────────────────────────────────────

export function encodeCode(data: unknown): string {
  const json = JSON.stringify(data);
  const payload = toBase64Url(lzwPack(new TextEncoder().encode(json)));
  return `${HEAD}${CODE_FORMAT}.${payload}.${checksum(payload)}`;
}

export type DecodeFailure = 'shape' | 'format' | 'checksum' | 'payload';
export type Decoded = { ok: true; data: unknown } | { ok: false; why: DecodeFailure };

/** 글을 풀어 안에 든 값을 돌려준다. 던지지 않는다 */
export function decodeCode(code: string): Decoded {
  if (typeof code !== 'string') return { ok: false, why: 'shape' };
  // 붙여 넣다 끼어든 빈칸과 줄바꿈은 봐준다
  const text = code.replace(/\s+/g, '');
  const m = /^CD(\d{1,4})\.([A-Za-z0-9_-]+)\.([a-z0-9]{14})$/.exec(text);
  if (!m) return { ok: false, why: 'shape' };
  if (Number(m[1]) !== CODE_FORMAT) return { ok: false, why: 'format' };
  const payload = m[2]!;
  if (checksum(payload) !== m[3]) return { ok: false, why: 'checksum' };
  try {
    const bytes = lzwUnpack(fromBase64Url(payload));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, data: JSON.parse(json) as unknown };
  } catch {
    return { ok: false, why: 'payload' };
  }
}
