/**
 * 생김새의 이름표. 같은 생김새는 (객체가 달라도, 키 순서가 달라도) 같은 이름표를 받는다.
 * 구운 장 창고의 열쇠이자, 떨림의 씨앗이다. 캔버스를 쓰지 않는다.
 */
import { hashString } from '@/core/rng';
import type { BulletLook, ChickenLook } from '../../look';

function canon(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : '0';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${k}:${canon(o[k])}`).join(',')}}`;
  }
  return '';
}

const keyCache = new WeakMap<object, string>();

/** 생김새를 한 줄로. 키 순서와 undefined 는 결과에 영향을 주지 않는다 */
export function lookKey(look: ChickenLook | BulletLook): string {
  let k = keyCache.get(look);
  if (k === undefined) {
    k = canon(look);
    keyCache.set(look, k);
  }
  return k;
}

const seedCache = new WeakMap<object, number>();

/**
 * 이름표에는 들지만 씨앗에는 들지 않는 칸: 엔진이 우두머리의 몸에 붙이는 표시(sim/boss 의 'down').
 * 자세가 달라 구운 장은 따로 두되, 같은 몸이니 무늬와 떨림은 그대로여야 한다
 */
const MARK = '_mark';

/** 생김새에서 나온 32비트 씨앗 */
export function lookHash(look: ChickenLook | BulletLook): number {
  let s = seedCache.get(look);
  if (s === undefined) {
    if (MARK in look) {
      const rest: Record<string, unknown> = { ...look };
      delete rest[MARK];
      s = hashString(canon(rest));
    } else {
      s = hashString(lookKey(look));
    }
    seedCache.set(look, s);
  }
  return s;
}
