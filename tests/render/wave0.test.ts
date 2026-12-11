/**
 * 새 아군 다섯 · 고누판 · 딱지 탄 · HUD 표식을 캔버스 없이 따진다.
 *  - 아군 다섯이 등록되고, 어느 자세에서도 숫자를 잃지 않고, save/restore 짝이 맞고, 닭의 더운 색을 쓰지 않는가
 *  - 연줄(tether)이 주인 쪽으로 이어지고, 처짐 셈이 맞는가
 *  - 고누판 장판과 딱지 탄이 그려지는가
 *  - HUD 표식: 자료가 없으면 아무것도 그리지 않고, 있으면 그리며, 자리 셈(눈금 줄 · 달 · 회피 칸 · 자물쇠)이 맞는가
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Camera } from '@/render/camera';
import { BULLET_SHAPES, drawBullet } from '@/render/bullets';
import {
  createHudMarks,
  dashSlots,
  gaugeRects,
  gaugeRows,
  headNumberOf,
  headTop,
  lockedSlots,
  lockSpot,
  MAX_GAUGE_ROWS,
  moonOf,
  moonPhaseAt,
  ropeFrac,
  sealWidth,
  type MarkEnv,
} from '@/render/hud/marks';
import { layoutHud } from '@/render/hud/layout';
import type { TextPainter } from '@/render/hud/text';
import { drawZone } from '@/render/layers/zones';
import type { CreaturePose } from '@/render/look';
import { P } from '@/render/palette';
import { stringSag } from '@/render/rigs/allies/yeon';
import { allyRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { Cards, Characters, Skills, Weapons } from '@/sim/registry';
import type { CardDef, CharacterDef, Enemy, Player, PlayerGauge, SkillDef, WeaponDef, WorldView, Zone, ZoneShape } from '@/sim/types';

const NEW_ALLIES = ['chumkkun', 'dongchae', 'yeon', 'gulleongsoe', 'sajatal'];

// ── 가짜 캔버스 (rigs-cast.test.ts 와 같은 꼴) ──────────────────────────────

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
  g: CanvasRenderingContext2D;
  log: string[];
  colors: Set<string>;
  depth(): number;
  alpha(): number;
}

function fake(): Fake {
  const log: string[] = [];
  const colors = new Set<string>();
  const state: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, fillStyle: '#000000', strokeStyle: '#000000', lineDashOffset: 0 };
  const stack: number[] = [];
  const g = new Proxy(
    {},
    {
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
    },
  ) as unknown as CanvasRenderingContext2D;
  return { g, log, colors, depth: () => stack.length, alpha: () => state.globalAlpha as number };
}

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = FakePath;
});

function drawn(label: string, draw: (g: CanvasRenderingContext2D) => void, min = 5): Fake {
  const f = fake();
  try {
    draw(f.g);
  } catch (e) {
    throw new Error(`${label}: ${(e as Error).message}`);
  }
  expect(f.depth(), `${label}: save/restore 짝`).toBe(0);
  expect(f.alpha(), `${label}: 알파를 남겼다`).toBe(1);
  expect(f.log.length, `${label}: 그린 것이 너무 적다`).toBeGreaterThanOrEqual(min);
  return f;
}

const pose = (over: Partial<CreaturePose>): CreaturePose => {
  const aim = over.aim ?? 0;
  return { t: 0, move: 0, aim, facing: Math.cos(aim) >= 0 ? 1 : -1, dash: 0, hurt: 0, downed: false, recoil: 0, ...over };
};

function rgb(c: string): [number, number, number] | null {
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)) as [number, number, number];
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]!].map((h) => parseInt(h + h, 16)) as [number, number, number];
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

/** 닭의 색으로 읽힐 만큼 붉고 진한가 (rigs-cast.test.ts 와 같은 판별) */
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

// ── 아군 다섯 ────────────────────────────────────────────────────────────────

describe('새 아군 리그', () => {
  it('다섯이 폴더에서 저절로 등록된다', () => {
    for (const id of NEW_ALLIES) expect(allyRigs[id], id).toBeDefined();
    expect(typeof allyRigs.yeon!.tether).toBe('function');
  });

  it('렌더러가 넘기는 자세(움직임 · 공격 · 기운 · 누움 · 왼쪽)에서 숫자를 잃지 않는다', () => {
    for (const id of NEW_ALLIES) {
      const rig = allyRigs[id]!;
      expect(rig.height, id).toBeGreaterThan(8);
      expect(rig.height, id).toBeLessThan(60);
      for (const t of [0, 0.53, 9.9, 3600.5]) {
        for (const move of [0, 0.4, 1]) {
          for (const recoil of [0, 0.5, 1]) {
            for (const aim of [0, Math.PI]) {
              drawn(`${id} t${t} m${move} r${recoil} a${aim}`, (g) => rig.draw(g, pose({ t, move, recoil, aim }), kit));
            }
          }
        }
        drawn(`${id} windup`, (g) => rig.draw(g, pose({ t, dash: 0.5 }), kit));
        drawn(`${id} stun`, (g) => rig.draw(g, pose({ t, downed: true }), kit));
      }
    }
  });

  it('공격하는 순간은 가만있을 때와 다르다', () => {
    for (const id of NEW_ALLIES) {
      const rig = allyRigs[id]!;
      const rest = drawn(id, (g) => rig.draw(g, pose({ t: 1 }), kit)).log.join('|');
      const hit = drawn(id, (g) => rig.draw(g, pose({ t: 1, recoil: 1 }), kit)).log.join('|');
      expect(hit, id).not.toBe(rest);
    }
  });

  it('굴렁쇠는 기운을 모은 꼴 · 누운 꼴이 서 있는 꼴과 다르다', () => {
    const rig = allyRigs.gulleongsoe!;
    const stand = drawn('stand', (g) => rig.draw(g, pose({ t: 1 }), kit)).log.join('|');
    expect(drawn('windup', (g) => rig.draw(g, pose({ t: 1, dash: 0.5 }), kit)).log.join('|')).not.toBe(stand);
    expect(drawn('stun', (g) => rig.draw(g, pose({ t: 1, downed: true }), kit)).log.join('|')).not.toBe(stand);
  });

  it('닭의 더운 색을 쓰지 않는다 (연줄 포함)', () => {
    const bad: string[] = [];
    const scan = (label: string, f: Fake): void => {
      for (const c of f.colors) if (chickenWarm(c)) bad.push(`${label} ${c}`);
    };
    for (const id of NEW_ALLIES) {
      const rig = allyRigs[id]!;
      for (const p of [pose({ t: 1 }), pose({ t: 1, recoil: 1, move: 1 }), pose({ t: 1, dash: 0.5 }), pose({ t: 1, downed: true })]) scan(id, drawn(id, (g) => rig.draw(g, p, kit)));
    }
    scan('yeon.tether', drawn('tether', (g) => allyRigs.yeon!.tether!(g, -80, 30, pose({ t: 1 }), kit, {})));
    expect(bad).toEqual([]);
  });
});

describe('연줄', () => {
  it('주인 손까지 이어지고 숫자를 잃지 않는다', () => {
    const rig = allyRigs.yeon!;
    for (const [ox, oy] of [
      [-80, 30],
      [120, -40],
      [0, 0.2],
      [-200, 0],
      [3, -31],
    ] as const) {
      for (const facing of [1, -1] as const) {
        const f = fake();
        rig.tether!(f.g, ox, oy, pose({ t: 2.2, facing, aim: facing > 0 ? 0 : Math.PI }), kit, { c: -1 });
        expect(f.depth()).toBe(0);
        expect(f.alpha()).toBe(1);
        const curve = f.log.find((l) => l.startsWith('quadraticCurveTo:'));
        if (curve) {
          // 줄의 끝이 주인의 손 자리
          const end = curve.split(':')[1]!.split(',').slice(2, 4).map(Number);
          expect(end[0]).toBeCloseTo(ox, 2);
          expect(end[1]).toBeCloseTo(oy, 2);
        }
      }
    }
  });

  it('멀면 팽팽하고 가까우면 처진다. 우는 닭을 쫓는 동안은 늘 팽팽하다', () => {
    expect(stringSag(200, {})).toBe(2);
    expect(stringSag(60, {})).toBeGreaterThan(stringSag(150, {}));
    expect(stringSag(60, { c: 3 })).toBe(2);
    expect(stringSag(60, { c: -1 })).toBeGreaterThan(2);
    // 짧은 줄은 더 일찍 팽팽해진다
    expect(stringSag(125, { short: 1 })).toBeLessThan(stringSag(125, {}));
    for (const d of [0, 1, 50, 500, 1e6]) expect(Number.isFinite(stringSag(d, {}))).toBe(true);
  });
});

// ── 고누판 · 딱지 ────────────────────────────────────────────────────────────

function zone(shape: ZoneShape, age: number, team: 0 | 1, delay = 0.4): Zone {
  return { id: 17, team, ownerId: 0, auth: true, x: 10, y: 20, angle: 0.3, shape, visual: 'gonu', color: team === 0 ? P.ice : null, age, delay, duration: 5, pulse: 0, dead: false };
}

describe('고누판 장판', () => {
  const shapes: ZoneShape[] = [
    { kind: 'circle', r: 110 },
    { kind: 'circle', r: 2 },
    { kind: 'rect', w: 120, h: 90 },
    { kind: 'line', len: 170, width: 44 },
    { kind: 'ring', r: 120, width: 30 },
    { kind: 'cone', r: 140, arc: 1 },
  ];

  it('전조 · 그어지는 중 · 깔린 판 · 걷히기 직전 어디서도 숫자를 잃지 않는다', () => {
    for (const shape of shapes) {
      for (const team of [0, 1] as const) {
        for (const age of [0.1, 0.45, 0.6, 2.2, 5.3]) {
          drawn(`gonu ${shape.kind} t${team} a${age}`, (g) => drawZone(g, zone(shape, age, team), age + 100, false));
        }
      }
    }
  });

  it('밤손님의 판은 찬 색이다', () => {
    const f = drawn('gonu', (g) => drawZone(g, zone({ kind: 'circle', r: 110 }, 3, 0), 3, false));
    expect([...f.colors].filter(chickenWarm)).toEqual([]);
  });

  it('돌이 시간에 따라 자리를 옮긴다', () => {
    const a = drawn('a', (g) => drawZone(g, zone({ kind: 'circle', r: 110 }, 3, 0), 3, false)).log.join('|');
    const b = drawn('b', (g) => drawZone(g, zone({ kind: 'circle', r: 110 }, 3, 0), 3.5, false)).log.join('|');
    expect(a).not.toBe(b);
  });
});

describe('딱지 탄', () => {
  it('모양 목록에 있고 그려진다 (밤손님 쪽은 찬 색)', () => {
    expect(BULLET_SHAPES).toContain('ttakji');
    for (const r of [3, 6, 12]) {
      const f = drawn(`ttakji ${r}`, (g) => drawBullet(g, { shape: 'ttakji' }, 0, r));
      expect([...f.colors].filter(chickenWarm), `r${r}`).toEqual([]);
      drawn(`ttakji hostile ${r}`, (g) => drawBullet(g, { shape: 'ttakji' }, 1, r));
    }
  });
});

// ── HUD 표식 ─────────────────────────────────────────────────────────────────

const W_ID = 'wave0test_weapon';
const S_ID = 'wave0test_skill';
const KEY = 'wave0test_key';
const MOON_CARD = 'wave0test_moon';
const FIRE_CARD = 'wave0test_fire';
const CHAR_ID = 'wave0test_char';

beforeAll(() => {
  // 표식이 읽는 칸만 채운 시험용 정의 (등록부는 시험 파일마다 따로다)
  if (!Weapons.find(W_ID)) Weapons.define({ id: W_ID, awaken: { requires: KEY, name: { ko: '깸' }, desc: { ko: '깸' } } } as unknown as WeaponDef);
  if (!Skills.find(S_ID)) Skills.define({ id: S_ID, awaken: { requires: KEY, name: { ko: '깸' }, desc: { ko: '깸' } } } as unknown as SkillDef);
  if (!Cards.find(MOON_CARD)) Cards.define({ id: MOON_CARD, suit: 'moon', rank: 'pi' } as unknown as CardDef);
  if (!Cards.find(FIRE_CARD)) Cards.define({ id: FIRE_CARD, suit: 'fire', rank: 'pi' } as unknown as CardDef);
  if (!Characters.find(CHAR_ID)) Characters.define({ id: CHAR_ID, dash: { dist: 80, time: 0.2, iframes: 0.2, cooldown: 1, charges: 1 } } as unknown as CharacterDef);
});

function player(over: Partial<Player> = {}, dashStat = 0): Player {
  return {
    charId: CHAR_ID,
    dashMax: 1,
    stats: { get: (id: string) => (id === 'dashCharges' ? dashStat : 0) },
    gauges: {},
    cards: [],
    weapon: { defId: W_ID, level: 1, awakened: false, cd: 0, charge: 0, shots: 0 },
    skills: [],
    ...over,
  } as unknown as Player;
}

function enemy(over: Partial<Enemy> & { headNumber?: string } = {}): Enemy {
  const { headNumber, ...rest } = over;
  return {
    id: 3,
    dead: false,
    spawnT: 0,
    def: { look: { size: 30 }, headNumber },
    data: {},
    boss: null,
    elite: false,
    leader: false,
    lockImmune: 0,
    facing: 1,
    x: 100,
    y: 100,
    px: 100,
    py: 100,
    radius: 12,
    scale: 1,
    flying: false,
    hp: 10,
    maxHp: 10,
    crow: 0,
    ...rest,
  } as unknown as Enemy;
}

const cam = { scale: 1, dpr: 1, tx: 640, ty: 360, sees: () => true } as unknown as Camera;
const painter = { width: () => 14, draw: () => 14 } as unknown as TextPainter;
const env = (): MarkEnv => ({ u: 1, D: 1, dt: 1 / 60, clock: 0, painter, clearTop: 0 });
const worldOf = (enemies: Enemy[], time = 3): WorldView => ({ enemies, combat: { time } }) as unknown as WorldView;

describe('HUD 표식: 자료가 없으면 아무것도 그리지 않는다', () => {
  it('눈금 · 달 패 · 모으기 · 잠김이 없는 밤손님', () => {
    const marks = createHudMarks();
    const lay = layoutHud(1280, 720);
    const f = fake();
    for (let i = 0; i < 3; i++) marks.panel(f.g, player(), worldOf([]), lay, env());
    expect(f.log).toEqual([]);
  });

  it('잠김을 묻는 함수를 주지 않으면 다 키운 연장에도 자물쇠가 없다 (기본은 잠긴 것 없음)', () => {
    const marks = createHudMarks({});
    const lay = layoutHud(1280, 720);
    const f = fake();
    const p = player({ weapon: { defId: W_ID, level: 5, awakened: false, cd: 0, charge: 0, shots: 0 } });
    marks.panel(f.g, p, worldOf([]), lay, env());
    expect(f.log).toEqual([]);
    // 칸 번호는 연장 하나 + 든 재주 수만큼
    expect(lockedSlots(p, undefined)).toEqual([false]);
  });

  it('머리 숫자 · 내성이 없는 닭', () => {
    const marks = createHudMarks();
    const f = fake();
    marks.world(f.g, worldOf([enemy(), enemy({ elite: true }), enemy({ headNumber: 'n' }), enemy({ headNumber: 'n', data: { n: 0.6 } })]), cam, 1, env());
    expect(f.log).toEqual([]);
  });

  it('보통 닭의 내성은 그리지 않는다 (우두머리 · 정예만)', () => {
    const f = fake();
    createHudMarks().world(f.g, worldOf([enemy({ lockImmune: 1.5 })]), cam, 1, env());
    expect(f.log).toEqual([]);
  });
});

describe('HUD 표식: 있으면 그린다', () => {
  it('눈금 줄', () => {
    const marks = createHudMarks();
    const lay = layoutHud(1280, 720);
    const p = player({ gauges: { a: { value: 2, max: 5, style: 'pips' }, b: { value: 0.5, max: 1, style: 'bar' } } });
    drawn('gauges', (g) => marks.panel(g, p, worldOf([]), lay, env()));
  });

  it('달 패를 쥐면 달이 뜬다', () => {
    const lay = layoutHud(1280, 720);
    const f = drawn('moon', (g) => createHudMarks().panel(g, player({ cards: [{ defId: MOON_CARD, stacks: 1 }] }), worldOf([], 12), lay, env()));
    expect(f.colors.has(P.moon)).toBe(true);
    const none = fake();
    createHudMarks().panel(none.g, player({ cards: [{ defId: FIRE_CARD, stacks: 1 }] }), worldOf([], 12), lay, env());
    expect(none.log).toEqual([]);
  });

  it('모으기 고리가 다 찬 프레임에 번쩍인다 (처음 본 프레임은 빼고)', () => {
    const marks = createHudMarks();
    const lay = layoutHud(1280, 720);
    const p = player();
    const quiet = fake();
    p.weapon.charge = 0.5;
    marks.panel(quiet.g, p, worldOf([]), lay, env());
    expect(quiet.log).toEqual([]);
    p.weapon.charge = 1;
    const f = drawn('flash', (g) => marks.panel(g, p, worldOf([]), lay, env()));
    expect(f.colors.has(P.white)).toBe(true);
    // 다 찬 채로 머물면 곧 사그라든다
    let last = f.log.length;
    for (let i = 0; i < 30; i++) {
      const h = fake();
      marks.panel(h.g, p, worldOf([]), lay, env());
      last = h.log.length;
    }
    expect(last).toBe(0);
  });

  it('다 키운 연장 · 재주의 열쇠 패가 잠겨 있으면 자물쇠를 건다', () => {
    const locked = (kind: 'card', id: string): boolean => kind === 'card' && id === KEY;
    const p = player({
      weapon: { defId: W_ID, level: 5, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [
        { defId: S_ID, level: 5, awakened: false, cd: 0, maxCd: 1 },
        { defId: S_ID, level: 4, awakened: false, cd: 0, maxCd: 1 },
        { defId: S_ID, level: 5, awakened: true, cd: 0, maxCd: 1 },
      ],
    });
    expect(lockedSlots(p, locked)).toEqual([true, true, false, false]);
    expect(lockedSlots(p, () => false)).toEqual([false, false, false, false]);
    drawn('lock', (g) => createHudMarks({ locked }).panel(g, p, worldOf([]), layoutHud(1280, 720), env()));
  });

  it('다섯째 재주 칸(사랑방 · 멍텅구리)에도 자물쇠를 건다', () => {
    const locked = (kind: 'card', id: string): boolean => kind === 'card' && id === KEY;
    const low = { defId: S_ID, level: 3, awakened: false, cd: 0, maxCd: 1 };
    const p = player({
      weapon: { defId: W_ID, level: 1, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [low, low, low, low, { defId: S_ID, level: 5, awakened: false, cd: 0, maxCd: 1 }],
    });
    expect(lockedSlots(p, locked)).toEqual([false, false, false, false, false, true]);
    const lay = layoutHud(1280, 720, { skillSlots: 5 });
    const f = drawn('lock 5', (g) => createHudMarks({ locked }).panel(g, p, worldOf([]), lay, env()));
    // 그린 것이 다섯째 칸 안에 있다 (자물쇠 몸통의 사각형)
    const R = lay.skills[4]!;
    const xs = f.log
      .filter((l) => /^(fillRect|rect|roundRect|moveTo|arc):/.test(l))
      .map((l) => Number(l.slice(l.indexOf(':') + 1).split(',')[0]));
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(R.x);
      expect(x).toBeLessThanOrEqual(R.x + R.w);
    }
  });

  it('자물쇠는 칸 안 오른쪽 위에 걸려 칸 위의 눈금과 겹치지 않는다', () => {
    for (const [w, h] of [
      [1280, 720],
      [1920, 1080],
      [800, 600],
    ] as const) {
      const lay = layoutHud(w, h);
      for (const R of [lay.weapon, ...lay.skills]) {
        const sp = lockSpot(R);
        // 고리 꼭대기(몸통 높이 0.62 · 고리 0.29) 와 몸통 양 끝이 칸 안에 든다
        expect(sp.y - sp.s * 0.31 - sp.s * 0.29, `${w}x${h}`).toBeGreaterThanOrEqual(R.y);
        expect(sp.y + sp.s * 0.31, `${w}x${h}`).toBeLessThanOrEqual(R.y + R.h / 2);
        expect(sp.x + sp.s / 2, `${w}x${h}`).toBeLessThanOrEqual(R.x + R.w);
        expect(sp.x - sp.s / 2, `${w}x${h}`).toBeGreaterThan(R.x + R.w / 2 - sp.s);
      }
    }
  });

  it('정예 · 우두머리의 내성에 금줄, 머리 숫자에 도장', () => {
    const rope = drawn('rope', (g) => createHudMarks().world(g, worldOf([enemy({ elite: true, lockImmune: 1.2 })]), cam, 1, env()));
    expect(rope.colors.has(P.henCream)).toBe(true);
    drawn('boss rope', (g) => createHudMarks().world(g, worldOf([enemy({ boss: {} as Enemy['boss'], lockImmune: 2 })]), cam, 1, env()));
    const seal = drawn('seal', (g) => createHudMarks().world(g, worldOf([enemy({ headNumber: 'n', data: { n: 3.9 } })]), cam, 1, env()));
    expect(seal.colors.has(P.cinnabar)).toBe(true);
  });
});

describe('HUD 표식: 셈', () => {
  it('달의 차오름: 그믐 → 보름 → 그믐, 공산명월은 늘 보름', () => {
    expect(moonPhaseAt(0, false)).toBeCloseTo(0);
    expect(moonPhaseAt(6, false)).toBeCloseTo(0.5);
    expect(moonPhaseAt(12, false)).toBeCloseTo(1);
    expect(moonPhaseAt(18, false)).toBeCloseTo(0.5);
    expect(moonPhaseAt(24, false)).toBeCloseTo(0);
    expect(moonPhaseAt(36, false)).toBeCloseTo(1);
    expect(moonPhaseAt(-6, false)).toBeCloseTo(0.5);
    expect(moonPhaseAt(7.3, true)).toBe(1);
  });

  it('달 패가 없으면 달도 없다. 차오르는 동안은 오른쪽이 밝다', () => {
    expect(moonOf(player(), 5)).toBeNull();
    expect(moonOf(player({ cards: [{ defId: FIRE_CARD, stacks: 2 }] }), 5)).toBeNull();
    expect(moonOf(player({ cards: [{ defId: MOON_CARD, stacks: 0 }] }), 5)).toBeNull();
    const m = moonOf(player({ cards: [{ defId: MOON_CARD, stacks: 1 }] }), 6)!;
    expect(m.phase).toBeCloseTo(0.5);
    expect(m.waxing).toBe(true);
    expect(moonOf(player({ cards: [{ defId: MOON_CARD, stacks: 1 }] }), 18)!.waxing).toBe(false);
  });

  it('눈금 줄: 이름 순으로 셋까지, 빈 것은 뺀다', () => {
    const keys: string[] = [];
    const rows: PlayerGauge[] = [];
    const g = (v: number, max = 3): PlayerGauge => ({ value: v, max, style: 'pips' });
    expect(gaugeRows(undefined, keys, rows)).toBe(0);
    expect(gaugeRows({}, keys, rows)).toBe(0);
    expect(gaugeRows({ d: g(1), a: g(2), c: g(3), b: g(0), z: g(1, 0) }, keys, rows)).toBe(MAX_GAUGE_ROWS);
    expect(keys).toEqual(['a', 'b', 'c']);
    expect(rows.map((r) => r.value)).toEqual([2, 0, 3]);
  });

  it('눈금 자리: 넓은 화면은 연장 칸 위로, 좁은 화면은 아래로 겹치지 않게 쌓는다', () => {
    const rows: PlayerGauge[] = [
      { value: 1, max: 5, style: 'pips' },
      { value: 0.3, max: 1, style: 'bar' },
      { value: 2, max: 20, style: 'pips' },
    ];
    for (const [w, h] of [
      [1280, 720],
      [1920, 1080],
    ] as const) {
      const lay = layoutHud(w, h);
      const rs = gaugeRects(lay, rows);
      expect(rs).toHaveLength(3);
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i]!;
        expect(r.y + r.h).toBeLessThanOrEqual(lay.weapon.y);
        expect(r.x).toBe(lay.weapon.x);
        expect(r.h).toBeGreaterThanOrEqual(9);
        if (i > 0) expect(r.y + r.h).toBeLessThanOrEqual(rs[i - 1]!.y);
      }
      // 점 다섯은 연장 칸 폭 안팎, 점 스물은 막대로 그려 칸 폭
      expect(rs[0]!.w).toBeLessThanOrEqual(lay.weapon.w * 1.2);
      expect(rs[2]!.w).toBe(lay.weapon.w);
    }
    const narrow = layoutHud(390, 844);
    expect(narrow.mode).toBe('narrow');
    const rs = gaugeRects(narrow, rows);
    expect(rs[0]!.y).toBeGreaterThanOrEqual(narrow.weapon.y + narrow.weapon.h);
  });

  it('회피 칸: 기본 칸과 능력치의 합이 0 이하면 그리지 않는다', () => {
    expect(dashSlots(player({}, 0))).toBe(1);
    expect(dashSlots(player({ dashMax: 3 }, 2))).toBe(3);
    expect(dashSlots(player({}, -1))).toBe(0);
    expect(dashSlots(player({}, -3))).toBe(0);
    expect(dashSlots(player({ dashMax: 9 }, 8))).toBe(6);
    // 모르는 밤손님: 시뮬레이션의 dashMax 를 따른다
    expect(dashSlots(player({ charId: 'nobody', dashMax: 0 }))).toBe(0);
    expect(dashSlots(player({ charId: 'nobody', dashMax: 2 }))).toBe(2);
  });

  it('머리 숫자: 내림, 0 이하 · 없는 값 · 숫자 아님은 0', () => {
    expect(headNumberOf(enemy())).toBe(0);
    expect(headNumberOf(enemy({ headNumber: 'n' }))).toBe(0);
    expect(headNumberOf(enemy({ headNumber: 'n', data: { n: 4.9 } }))).toBe(4);
    expect(headNumberOf(enemy({ headNumber: 'n', data: { n: -2 } }))).toBe(0);
    expect(headNumberOf(enemy({ headNumber: 'n', data: { n: Number.NaN } }))).toBe(0);
  });

  it('금줄 길이와 머리 위 높이', () => {
    expect(ropeFrac(2)).toBe(1);
    expect(ropeFrac(1)).toBe(0.5);
    expect(ropeFrac(0)).toBe(0);
    expect(ropeFrac(5)).toBe(1);
    // 대장 표식 · 울음 게이지가 있으면 그 위로 올라간다
    const plain = headTop(enemy(), 100);
    expect(headTop(enemy({ leader: true }), 100)).toBeLessThan(plain);
    expect(headTop(enemy({ crow: 0.5 }), 100)).toBeLessThan(plain);
    expect(headTop(enemy({ flying: true }), 100)).toBeLessThan(plain);
    expect(sealWidth(13, 4)).toBe(13);
    expect(sealWidth(13, 30)).toBeGreaterThan(30);
  });
});
