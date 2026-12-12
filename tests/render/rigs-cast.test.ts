/**
 * 밤손님·연장·소품·아군 리그를 캔버스 없이 따진다:
 *  - 등록부에 명단(docs/plan/roster.md)의 이름이 빠짐없이, 군더더기 없이 있는가
 *  - 어느 자세에서도 좌표가 숫자를 잃지 않는가(NaN·Infinity 가 캔버스로 가면 그 프레임이 통째로 안 그려진다)
 *  - save/restore 짝이 맞고 알파를 남기지 않는가
 *  - 소품은 같은 씨앗에 같은 그림을 내는가(한 번 구워 쓰므로)
 *  - 밤손님 쪽 그림에 닭의 더운 색이 섞이지 않았는가
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { CreaturePose } from '@/render/look';
import { P } from '@/render/palette';
import type { G } from '@/render/rigs/api';
import { allyRigs, bossOverlays, creatureRigs, heldRigs, propRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';

const CREATURES = ['jokjebi', 'yeou', 'bueongi', 'sak', 'dokkaebi', 'neoguri', 'dukkeobi', 'horangi'];
const WEAPONS = [
  'saechong', 'hwal', 'ttakchong', 'hwaseung', 'buchae', 'bangul', 'yeopjeon', 'solip', 'dokkaebibul', 'buk', 'meokmul', 'godeureum',
  'banditbul', 'horibyeong', 'dambaetdae', 'busitdol', 'tteokme', 'nat', 'geomungo', 'dadeumi', 'malttuk', 'kkwaenggwari', 'yeouguseul', 'deungjan',
];
const PROPS = [
  'jangdok', 'jipdeomi', 'ultari', 'moitong', 'sure', 'bawi', 'geuruteogi', 'pojangmacha', 'deungrong', 'gireumtong',
  'dungji', 'aldeomi', 'seoksun', 'jajak', 'ppuri', 'hwaro', 'jangseungdol', 'sotdae', 'hwaetdae',
];
const ALLIES = ['heosuabi', 'jangseung', 'wisp', 'geurimja', 'paengi', 'saekki', 'banditbul', 'dukkeobi_saekki', 'chumkkun', 'dongchae', 'yeon', 'gulleongsoe', 'sajatal'];

// ── 가짜 캔버스 ──────────────────────────────────────────────────────────────

/** 숫자 인자가 하나라도 유한하지 않으면 그 자리에서 던진다 */
function check(name: string, args: readonly unknown[]): void {
  for (const a of args) {
    if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${name}(${args.map(String).join(', ')})`);
  }
}

class FakePath {
  readonly ops: string[] = [];
  constructor(from?: FakePath) {
    if (from) this.ops.push(...from.ops);
  }
  private op(name: string, args: readonly unknown[]): void {
    check(`Path2D.${name}`, args);
    this.ops.push(`${name}:${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : '')).join(',')}`);
  }
  addPath(p: FakePath): void {
    this.ops.push(...p.ops);
  }
  moveTo(...a: number[]): void {
    this.op('moveTo', a);
  }
  lineTo(...a: number[]): void {
    this.op('lineTo', a);
  }
  bezierCurveTo(...a: number[]): void {
    this.op('bezierCurveTo', a);
  }
  quadraticCurveTo(...a: number[]): void {
    this.op('quadraticCurveTo', a);
  }
  arc(...a: unknown[]): void {
    this.op('arc', a);
  }
  arcTo(...a: number[]): void {
    this.op('arcTo', a);
  }
  ellipse(...a: unknown[]): void {
    this.op('ellipse', a);
  }
  rect(...a: number[]): void {
    this.op('rect', a);
  }
  roundRect(...a: unknown[]): void {
    this.op('roundRect', a);
  }
  closePath(): void {
    this.ops.push('close');
  }
}

interface Fake {
  g: G;
  /** 그린 순서 그대로의 기록 */
  log: string[];
  colors: Set<string>;
  depth(): number;
  alpha(): number;
}

function fake(): Fake {
  const log: string[] = [];
  const colors = new Set<string>();
  const state: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000000', strokeStyle: '#000000' };
  const stack: number[] = [];
  const target = {};
  const g = new Proxy(target, {
    get(_t, key) {
      if (typeof key !== 'string') return undefined;
      if (key in state) return state[key];
      if (key === 'save') return () => stack.push(state.globalAlpha as number);
      if (key === 'restore')
        return () => {
          if (!stack.length) throw new Error('restore 가 save 보다 많다');
          state.globalAlpha = stack.pop();
        };
      return (...args: unknown[]) => {
        check(key, args);
        const path = args.find((a): a is FakePath => a instanceof FakePath);
        log.push(`${key}:${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : '')).join(',')}${path ? `[${path.ops.join(' ')}]` : ''}`);
        return undefined;
      };
    },
    set(_t, key, value) {
      if (typeof key !== 'string') return true;
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key} = ${value}`);
      state[key] = value;
      if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') colors.add(value);
      log.push(`${key}=${String(value)}`);
      return true;
    },
  }) as unknown as G;
  return { g, log, colors, depth: () => stack.length, alpha: () => state.globalAlpha as number };
}

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = FakePath;
});

/** 한 번 그리고, 짝이 맞는지 본다 */
function drawn(label: string, draw: (g: G) => void): Fake {
  const f = fake();
  try {
    draw(f.g);
  } catch (e) {
    throw new Error(`${label}: ${(e as Error).message}`);
  }
  expect(f.depth(), `${label}: save/restore 짝`).toBe(0);
  expect(f.alpha(), `${label}: 알파를 남겼다`).toBe(1);
  expect(f.log.length, `${label}: 아무것도 그리지 않았다`).toBeGreaterThan(4);
  return f;
}

const pose = (over: Partial<CreaturePose>): CreaturePose => {
  const aim = over.aim ?? 0;
  return { t: 0, move: 0, aim, facing: Math.cos(aim) >= 0 ? 1 : -1, dash: 0, hurt: 0, downed: false, recoil: 0, ...over };
};

/** 판에서 나올 수 있는 자세들: 렌더러가 넘기는 값의 범위 끝까지 */
function poses(): CreaturePose[] {
  const out: CreaturePose[] = [];
  for (const t of [0, 0.37, 1.91, 12.345, 3600.5]) {
    for (let a = 0; a < 8; a++) out.push(pose({ t, aim: (a / 8) * Math.PI * 2 - Math.PI }));
    for (const move of [0.2, 1]) out.push(pose({ t, move }));
    for (const dash of [0.01, 0.3, 0.6, 1]) out.push(pose({ t, move: 1, dash }));
    for (const hurt of [0.1, 0.5, 1]) out.push(pose({ t, hurt }));
    for (const recoil of [0.2, 1]) out.push(pose({ t, recoil, move: 0.5 }));
    out.push(pose({ t, downed: true }));
    out.push(pose({ t, downed: true, hurt: 1, dash: 0.5, recoil: 1, move: 1 }));
    out.push(pose({ t, move: 1, dash: 1, hurt: 1, recoil: 1, aim: 2.2 }));
  }
  return out;
}

// ── 색 ───────────────────────────────────────────────────────────────────────

function rgb(c: string): [number, number, number] | null {
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) {
    const n = parseInt(m[1]!, 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]!].map((h) => parseInt(h + h, 16)) as [number, number, number];
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

/** 닭의 색으로 읽힐 만큼 붉고 진한가: 색상이 빨강~주황이고 채도가 높다 */
function chickenWarm(c: string): boolean {
  const v = rgb(c);
  if (!v) return false;
  const [r, g, b] = v.map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (max < 0.35 || d / max < 0.5) return false;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h < 42 || h > 340;
}

// ── 등록부 ───────────────────────────────────────────────────────────────────

describe('등록부', () => {
  it('명단의 이름이 빠짐없이, 군더더기 없이 있다', () => {
    expect(Object.keys(creatureRigs).sort()).toEqual([...CREATURES].sort());
    expect(Object.keys(heldRigs).sort()).toEqual([...WEAPONS].sort());
    expect(Object.keys(propRigs).sort()).toEqual([...PROPS].sort());
    expect(Object.keys(allyRigs).sort()).toEqual([...ALLIES].sort());
  });

  it('도우미 파일(_로 시작)은 리그로 실리지 않는다', () => {
    for (const reg of [creatureRigs, heldRigs, propRigs, allyRigs, bossOverlays]) {
      for (const id of Object.keys(reg)) expect(id.startsWith('_')).toBe(false);
    }
  });

  it('우두머리 덧그림은 꼴이 맞는 것만 실린다', () => {
    for (const [id, rig] of Object.entries(bossOverlays)) {
      expect(typeof rig.under === 'function' || typeof rig.over === 'function', id).toBe(true);
    }
  });
});

// ── 밤손님 ───────────────────────────────────────────────────────────────────

describe('밤손님 리그', () => {
  it('키와 손 자리가 약속한 범위에 있다', () => {
    for (const id of CREATURES) {
      const rig = creatureRigs[id]!;
      expect(rig.height, id).toBeGreaterThanOrEqual(22);
      expect(rig.height, id).toBeLessThanOrEqual(36);
      // 손은 몸 앞, 땅과 머리 사이
      expect(rig.hand.x, id).toBeGreaterThan(4);
      expect(rig.hand.x, id).toBeLessThan(rig.height * 0.75);
      expect(rig.hand.y, id).toBeLessThan(0);
      expect(rig.hand.y, id).toBeGreaterThan(-rig.height);
    }
  });

  it('어느 자세에서도 숫자를 잃지 않고 짝이 맞는다', () => {
    const all = poses();
    for (const id of CREATURES) {
      const rig = creatureRigs[id]!;
      all.forEach((p, i) => drawn(`${id} #${i}`, (g) => rig.draw(g, p, kit)));
    }
  });

  it('쓰러지면 서 있을 때와 다르게 그린다', () => {
    for (const id of CREATURES) {
      const rig = creatureRigs[id]!;
      const up = drawn(id, (g) => rig.draw(g, pose({ t: 1 }), kit)).log.join('|');
      const down = drawn(id, (g) => rig.draw(g, pose({ t: 1, downed: true }), kit)).log.join('|');
      const dash = drawn(id, (g) => rig.draw(g, pose({ t: 1, move: 1, dash: 0.4 }), kit)).log.join('|');
      const hurt = drawn(id, (g) => rig.draw(g, pose({ t: 1, hurt: 1 }), kit)).log.join('|');
      expect(down, id).not.toBe(up);
      expect(dash, id).not.toBe(up);
      expect(hurt, id).not.toBe(up);
    }
  });

  it('같은 자세는 같은 그림이다(난수를 쓰지 않는다)', () => {
    for (const id of CREATURES) {
      const rig = creatureRigs[id]!;
      const p = pose({ t: 2.5, move: 1, aim: 0.4 });
      const a = drawn(id, (g) => rig.draw(g, p, kit)).log.join('|');
      const b = drawn(id, (g) => rig.draw(g, p, kit)).log.join('|');
      expect(a, id).toBe(b);
    }
  });
});

// ── 연장 ─────────────────────────────────────────────────────────────────────

describe('연장 리그', () => {
  it('총구는 손에서 10~30 사이다', () => {
    for (const id of WEAPONS) {
      const rig = heldRigs[id]!;
      expect(rig.muzzle, id).toBeGreaterThanOrEqual(10);
      expect(rig.muzzle, id).toBeLessThanOrEqual(30);
    }
  });

  it('쉬든 쏘든 모으든 숫자를 잃지 않는다', () => {
    for (const id of WEAPONS) {
      const rig = heldRigs[id]!;
      for (const t of [0, 0.41, 7.77, 3600.5]) {
        for (const recoil of [0, 0.3, 1]) {
          for (const charge of [0, 0.5, 1]) drawn(`${id} t${t} r${recoil} c${charge}`, (g) => rig.draw(g, kit, t, recoil, charge));
        }
      }
    }
  });

  it('쏜 순간은 쉬는 모습과 다르다', () => {
    for (const id of WEAPONS) {
      const rig = heldRigs[id]!;
      const rest = drawn(id, (g) => rig.draw(g, kit, 1, 0, 0)).log.join('|');
      const fired = drawn(id, (g) => rig.draw(g, kit, 1, 1, 0)).log.join('|');
      expect(fired, id).not.toBe(rest);
    }
  });
});

// ── 소품 ─────────────────────────────────────────────────────────────────────

describe('소품 리그', () => {
  it('크기가 적혀 있다', () => {
    for (const id of PROPS) {
      const rig = propRigs[id]!;
      expect(rig.w, id).toBeGreaterThan(8);
      expect(rig.h, id).toBeGreaterThan(8);
      expect(rig.w, id).toBeLessThan(200);
      expect(rig.h, id).toBeLessThan(140);
    }
  });

  it('씨앗과 흔들림이 무엇이든 숫자를 잃지 않는다', () => {
    for (const id of PROPS) {
      const rig = propRigs[id]!;
      for (const seed of [0, 1, 2, 3, 4, 5, 6, 77, 123456]) {
        for (const shake of [0, 0.004, 0.5, 1]) drawn(`${id} s${seed} k${shake}`, (g) => rig.draw(g, kit, seed, shake));
      }
    }
  });

  it('같은 씨앗은 같은 그림이다(한 번 구워서 쓴다)', () => {
    for (const id of PROPS) {
      const rig = propRigs[id]!;
      const a = drawn(id, (g) => rig.draw(g, kit, 3, 0)).log.join('|');
      const b = drawn(id, (g) => rig.draw(g, kit, 3, 0)).log.join('|');
      expect(a, id).toBe(b);
    }
  });

  it('씨앗이 다르면 조금이라도 다르게 생겼다', () => {
    for (const id of PROPS) {
      const rig = propRigs[id]!;
      const looks = new Set([1, 2, 3, 4, 5, 6].map((seed) => drawn(id, (g) => rig.draw(g, kit, seed, 0)).log.join('|')));
      expect(looks.size, id).toBeGreaterThanOrEqual(2);
    }
  });
});

// ── 아군 ─────────────────────────────────────────────────────────────────────

describe('아군 리그', () => {
  it('렌더러가 넘기는 자세(움직임·공격)에서 숫자를 잃지 않는다', () => {
    for (const id of ALLIES) {
      const rig = allyRigs[id]!;
      expect(rig.height, id).toBeGreaterThan(8);
      expect(rig.height, id).toBeLessThan(60);
      for (const t of [0, 0.53, 9.9, 3600.5]) {
        for (const move of [0, 0.4, 1]) {
          for (const recoil of [0, 0.5, 1]) {
            for (const aim of [0, Math.PI, -1.2]) drawn(`${id} t${t} m${move} r${recoil}`, (g) => rig.draw(g, pose({ t, move, recoil, aim }), kit));
          }
        }
      }
    }
  });

  it('수명(pose.life)을 받아도 숫자를 잃지 않는다. 팽이는 1초 아래로 남으면 비틀거린다', () => {
    for (const id of ALLIES) {
      const rig = allyRigs[id]!;
      for (const life of [Infinity, 5, 1, 0.99, 0.5, 0.125, 0]) drawn(`${id} life${life}`, (g) => rig.draw(g, pose({ t: 2.3, life }), kit));
    }
    const top = allyRigs.paengi!;
    const at = (life: number | undefined, t = 2.3): string => drawn(`paengi ${life}`, (g) => top.draw(g, pose({ t, life }), kit)).log.join('|');
    // 아직 힘이 남았으면(1초 이상, 끝없음, 모름) 같은 그림
    expect(at(5)).toBe(at(undefined));
    expect(at(Infinity)).toBe(at(undefined));
    // 다 돌아 가면 달라진다
    expect(at(0.4)).not.toBe(at(5));
    expect(at(0.4, 4.1)).not.toBe(at(5, 4.1));
  });

  it('공격하는 순간은 가만있을 때와 다르다', () => {
    for (const id of ALLIES) {
      const rig = allyRigs[id]!;
      const rest = drawn(id, (g) => rig.draw(g, pose({ t: 1 }), kit)).log.join('|');
      const hit = drawn(id, (g) => rig.draw(g, pose({ t: 1, recoil: 1 }), kit)).log.join('|');
      expect(hit, id).not.toBe(rest);
    }
  });
});

// ── 색의 뜻 ──────────────────────────────────────────────────────────────────

describe('색', () => {
  it('더운 색 판별이 닭의 색은 잡고 밤손님의 색은 놓아준다', () => {
    for (const c of [P.vermilion, P.cinnabar, P.persimmon]) expect(chickenWarm(c), c).toBe(true);
    for (const c of [P.jade, P.celadon, P.wisp, P.ice, P.moon, P.violet, P.venom, P.shade, P.ink, P.paperLit, P.indigo]) expect(chickenWarm(c), c).toBe(false);
    // 화로의 불은 더운 색이다 — 가짜 캔버스가 색을 실제로 받아 적는지도 여기서 확인된다
    const hwaro = drawn('hwaro', (g) => propRigs.hwaro!.draw(g, kit, 1, 0));
    expect([...hwaro.colors].some(chickenWarm)).toBe(true);
  });

  it('밤손님·연장·아군에 닭의 더운 색을 쓰지 않는다', () => {
    const bad: string[] = [];
    const scan = (label: string, f: Fake): void => {
      for (const c of f.colors) if (chickenWarm(c)) bad.push(`${label} ${c}`);
    };
    for (const id of CREATURES) {
      const rig = creatureRigs[id]!;
      for (const p of [pose({ t: 1 }), pose({ t: 1, move: 1, dash: 0.5 }), pose({ t: 1, hurt: 1 }), pose({ t: 1, downed: true })]) scan(id, drawn(id, (g) => rig.draw(g, p, kit)));
    }
    for (const id of WEAPONS) {
      const rig = heldRigs[id]!;
      scan(id, drawn(id, (g) => rig.draw(g, kit, 1, 0, 0)));
      scan(id, drawn(id, (g) => rig.draw(g, kit, 1, 1, 1)));
    }
    for (const id of ALLIES) {
      const rig = allyRigs[id]!;
      scan(id, drawn(id, (g) => rig.draw(g, pose({ t: 1 }), kit)));
      scan(id, drawn(id, (g) => rig.draw(g, pose({ t: 1, recoil: 1, move: 1 }), kit)));
    }
    expect(bad).toEqual([]);
  });
});
