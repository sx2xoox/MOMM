import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import {
  checksum,
  decodeCode,
  encodeCode,
  fromBase64Url,
  lzwPack,
  lzwUnpack,
  toBase64Url,
} from '@/meta/codec';
import { freshSave } from '@/meta';

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

function randomBytes(rng: Rng, n: number, alphabet = 256): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = rng.int(0, alphabet - 1);
  return out;
}

describe('base64url', () => {
  it('어떤 길이든 그대로 돌아온다', () => {
    const rng = new Rng('b64');
    for (let n = 0; n <= 70; n++) {
      const bytes = randomBytes(rng, n);
      const text = toBase64Url(bytes);
      expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(fromBase64Url(text)).toEqual(bytes);
    }
  });

  it('틀린 글자는 받지 않는다', () => {
    expect(() => fromBase64Url('ab+/')).toThrow();
    expect(() => fromBase64Url('한글')).toThrow();
    expect(() => fromBase64Url('abcde')).toThrow();
  });
});

describe('LZW', () => {
  const roundTrip = (bytes: Uint8Array): void => {
    expect(lzwUnpack(lzwPack(bytes))).toEqual(bytes);
  };

  it('빈 것과 한 글자', () => {
    roundTrip(new Uint8Array(0));
    roundTrip(Uint8Array.of(0));
    roundTrip(Uint8Array.of(255));
    roundTrip(Uint8Array.of(7, 7));
  });

  it('같은 글자가 이어질 때 (방금 만든 낱말을 곧바로 가리키는 경우)', () => {
    for (const n of [2, 3, 4, 5, 10, 100, 1000, 70000]) roundTrip(new Uint8Array(n).fill(97));
    roundTrip(bytesOf('abababababababababababababab'));
    roundTrip(bytesOf('aabaabaaabaaabaaaabaaaab'.repeat(40)));
  });

  it('무작위 바이트, 여러 길이와 여러 글자 수', () => {
    const rng = new Rng('lzw');
    for (let round = 0; round < 300; round++) {
      const alphabet = rng.pick([2, 3, 4, 16, 64, 256]);
      roundTrip(randomBytes(rng, rng.int(0, 600), alphabet));
    }
  });

  it('부호 폭이 바뀌는 경계와 사전이 다 찬 뒤에도 맞는다', () => {
    const rng = new Rng('big');
    // 사전 65,536칸을 넘겨 채운다
    roundTrip(randomBytes(rng, 400_000));
    roundTrip(randomBytes(rng, 300_000, 4));
    // 폭이 넘어가는 자리(부호 257, 513, 1025 … 번째) 언저리 길이들
    for (const n of [255, 256, 257, 258, 511, 512, 513, 1023, 1024, 1025, 4095, 4096, 4097]) {
      roundTrip(randomBytes(rng, n));
      roundTrip(randomBytes(rng, n * 3, 3));
    }
  });

  it('저장 같은 글은 눈에 띄게 줄어든다', () => {
    const save = freshSave(1_700_000_000_000);
    for (let i = 0; i < 300; i++) {
      save.counters[`kill:chicken${i % 60}`] = i * 13;
      save.codex.seen[`card.number${i}`] = true;
    }
    const raw = bytesOf(JSON.stringify(save));
    const packed = lzwPack(raw);
    expect(packed.length).toBeLessThan(raw.length * 0.5);
    expect(lzwUnpack(packed)).toEqual(raw);
  });

  it('틀린 부호는 던지고, 너무 커지는 것은 받지 않는다', () => {
    // 첫 부호가 글자가 아니다 (8비트 255 뒤 9비트 값 300 은 아직 없는 낱말)
    expect(() => lzwUnpack(Uint8Array.of(0xff, 0xff, 0xff))).toThrow();
    const bomb = lzwPack(new Uint8Array(200_000).fill(1));
    expect(bomb.length).toBeLessThan(2000);
    expect(() => lzwUnpack(bomb, 100_000)).toThrow();
    // 아무 바이트나 넣어도 던지거나 끝날 뿐, 멈추지 않는다
    const rng = new Rng('junk');
    for (let i = 0; i < 200; i++) {
      const junk = randomBytes(rng, rng.int(1, 200));
      try {
        lzwUnpack(junk, 1_000_000);
      } catch {
        /* 던져도 된다 */
      }
    }
  });
});

describe('내보내는 글', () => {
  it('값이 그대로 돌아온다 (한글 포함)', () => {
    const data = { v: 1, nickname: '밤손님 족제비', list: [1, 2, 3], nested: { 깃털: 12.5, on: true, none: null } };
    const code = encodeCode(data);
    expect(code).toMatch(/^CD1\.[A-Za-z0-9_-]+\.[a-z0-9]{14}$/);
    expect(decodeCode(code)).toEqual({ ok: true, data });
  });

  it('붙여 넣다 끼어든 빈칸과 줄바꿈은 봐준다', () => {
    const code = encodeCode({ v: 1, a: 'b' });
    const messy = `  ${code.slice(0, 10)}\n${code.slice(10, 20)} \t${code.slice(20)}\r\n`;
    expect(decodeCode(messy)).toEqual({ ok: true, data: { v: 1, a: 'b' } });
  });

  it('한 글자라도 바뀌면 받지 않는다', () => {
    const code = encodeCode({ v: 1, feathers: 10, eggs: 0, name: '족제비' });
    const [head, payload, sum] = code.split('.') as [string, string, string];
    for (let i = 0; i < payload.length; i++) {
      const swapped = payload[i] === 'A' ? 'B' : 'A';
      const tampered = `${head}.${payload.slice(0, i)}${swapped}${payload.slice(i + 1)}.${sum}`;
      expect(decodeCode(tampered)).toEqual({ ok: false, why: 'checksum' });
    }
    const badSum = `${head}.${payload}.${sum.slice(0, -1)}${sum.endsWith('0') ? '1' : '0'}`;
    expect(decodeCode(badSum)).toEqual({ ok: false, why: 'checksum' });
    expect(decodeCode(`${head}.${payload.slice(0, -4)}.${sum}`).ok).toBe(false);
  });

  it('꼴이 다른 글, 모르는 판의 글', () => {
    expect(decodeCode('')).toEqual({ ok: false, why: 'shape' });
    expect(decodeCode('아무 글')).toEqual({ ok: false, why: 'shape' });
    expect(decodeCode('CD1.abc')).toEqual({ ok: false, why: 'shape' });
    expect(decodeCode(undefined as unknown as string)).toEqual({ ok: false, why: 'shape' });
    const code = encodeCode({ v: 1 });
    expect(decodeCode(code.replace(/^CD1/, 'CD2'))).toEqual({ ok: false, why: 'format' });
  });

  it('검사값은 맞지만 속이 저장이 아닌 글', () => {
    const payload = toBase64Url(lzwPack(bytesOf('{"v":1,')));
    expect(decodeCode(`CD1.${payload}.${checksum(payload)}`)).toEqual({ ok: false, why: 'payload' });
    const junk = toBase64Url(Uint8Array.of(0xff, 0xff, 0xff, 0xff));
    expect(decodeCode(`CD1.${junk}.${checksum(junk)}`)).toEqual({ ok: false, why: 'payload' });
  });
});
