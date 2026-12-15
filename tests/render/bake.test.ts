/**
 * 닭 리그와 구운 장 창고에서 캔버스 없이 따질 수 있는 것들:
 * 생김새 이름표(창고의 열쇠), 장 번호와 대표 시각의 짝, 자세 계산이 숫자를 잃지 않는지.
 */
import { describe, expect, it } from 'vitest';
import type { Anim, ChickenBody, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import { BAKE_MAX_SIZE } from '@/render/bake';
import { BULLET_SHAPES, bulletReach } from '@/render/bullets';
import { ANIMS, ANIM_FRAMES, SPAWN_TIME, animFrame, chickenBounds, frameTime, lookHash, lookKey, walkPeriod } from '@/render/rigs/chicken';
import { AURA_KINDS } from '@/render/rigs/chicken/aura';
import { EXTRA_KINDS } from '@/render/rigs/chicken/extras';
import { poseOf } from '@/render/rigs/chicken/pose';
import { kit } from '@/render/rigs/kit';

const BODIES: ChickenBody[] = ['hen', 'rooster', 'chick', 'egg', 'roast', 'bone', 'ghost', 'feet', 'head', 'fat', 'tall', 'serpent'];

const hen: ChickenLook = { body: 'hen', size: 30, palette: { body: P.henWhite } };

describe('생김새 이름표', () => {
  it('키 순서가 달라도 같은 이름표를 준다', () => {
    const a: ChickenLook = { body: 'rooster', size: 40, palette: { body: P.henRust, tail: P.henCream }, comb: 'spike', gait: 0.7 };
    const b: ChickenLook = { gait: 0.7, comb: 'spike', palette: { tail: P.henCream, body: P.henRust }, size: 40, body: 'rooster' };
    expect(lookKey(a)).toBe(lookKey(b));
    expect(lookHash(a)).toBe(lookHash(b));
  });

  it('undefined 로 둔 칸은 없는 칸과 같다', () => {
    const a: ChickenLook = { body: 'hen', size: 30, palette: { body: P.henWhite } };
    const b: ChickenLook = { body: 'hen', size: 30, palette: { body: P.henWhite, wing: undefined }, comb: undefined, extras: undefined };
    expect(lookKey(a)).toBe(lookKey(b));
  });

  it('하나라도 다르면 다른 이름표를 준다', () => {
    const variants: ChickenLook[] = [
      hen,
      { ...hen, size: 31 },
      { ...hen, body: 'fat' },
      { ...hen, comb: 'rose' },
      { ...hen, pattern: 'barred' },
      { ...hen, palette: { body: P.henBrown } },
      { ...hen, extras: [{ kind: 'gat' }] },
      { ...hen, extras: [{ kind: 'gat', amount: 0.9 }] },
      { ...hen, extras: [{ kind: 'gat' }, { kind: 'scarf' }] },
      { ...hen, extras: [{ kind: 'scarf' }, { kind: 'gat' }] },
      { ...hen, aura: { kind: 'flame', color: P.persimmon } },
      { ...hen, aura: { kind: 'glow', color: P.persimmon } },
    ];
    const keys = new Set(variants.map(lookKey));
    expect(keys.size).toBe(variants.length);
  });

  it('같은 객체는 몇 번을 물어도 같은 씨앗을 준다', () => {
    const first = lookHash(hen);
    expect(lookHash(hen)).toBe(first);
    expect(Number.isInteger(first)).toBe(true);
    expect(lookHash({ shape: 'orb' })).not.toBe(lookHash({ shape: 'egg' }));
  });
});

describe('동작의 장', () => {
  it('장 수는 약속대로다', () => {
    expect(ANIM_FRAMES).toEqual({ idle: 4, walk: 8, windup: 3, attack: 3, crow: 4, stun: 4, hurt: 2, spawn: 5, fly: 4, burrow: 4 });
    expect([...ANIMS].sort()).toEqual(Object.keys(ANIM_FRAMES).sort());
  });

  it('어느 시각에도 장 번호가 범위를 벗어나지 않는다', () => {
    for (const anim of ANIMS) {
      for (let i = -5; i < 900; i++) {
        const frame = animFrame(hen, anim, i * 0.0137);
        expect(Number.isInteger(frame)).toBe(true);
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(ANIM_FRAMES[anim]);
      }
    }
  });

  it('모든 장이 실제로 쓰인다', () => {
    for (const anim of ANIMS) {
      const seen = new Set<number>();
      for (let i = 0; i < 4000; i++) seen.add(animFrame(hen, anim, i * 0.004));
      expect(seen.size).toBe(ANIM_FRAMES[anim]);
    }
  });

  it('장의 대표 시각은 그 장으로 되돌아온다', () => {
    const looks: ChickenLook[] = [hen, { ...hen, size: 80, gait: 0.1 }, { ...hen, size: 16, gait: 1 }];
    for (const look of looks) {
      for (const anim of ANIMS) {
        for (let frame = 0; frame < ANIM_FRAMES[anim]; frame++) {
          // 걷기는 장의 첫머리가 대표 시각이라 경계에서 살짝 안쪽을 본다
          const t = frameTime(look, anim, frame) + 1e-6;
          expect(animFrame(look, anim, t)).toBe(frame);
        }
      }
    }
  });

  it('한 번 하고 마는 동작은 마지막 장에서 멈춘다', () => {
    const once: Anim[] = ['attack', 'hurt', 'spawn'];
    for (const anim of once) expect(animFrame(hen, anim, 30)).toBe(ANIM_FRAMES[anim] - 1);
    expect(animFrame(hen, 'spawn', SPAWN_TIME)).toBe(ANIM_FRAMES.spawn - 1);
  });

  it('큰 닭과 뒤뚱거리는 닭은 느리게 걷는다', () => {
    expect(walkPeriod({ ...hen, size: 120 })).toBeGreaterThan(walkPeriod(hen));
    expect(walkPeriod({ ...hen, gait: 0 })).toBeGreaterThan(walkPeriod({ ...hen, gait: 1 }));
  });
});

describe('자세', () => {
  it('어느 몸 · 어느 동작 · 어느 시각에도 숫자를 잃지 않는다', () => {
    for (const body of BODIES) {
      const look: ChickenLook = { body, size: 34, palette: { body: P.henWhite } };
      for (const anim of ANIMS) {
        for (const t of [-1, 0, 0.016, 0.05, 0.1, 0.21, 0.35, 0.6, 1.3, 7.77, 3600]) {
          for (const charge of [undefined, 0, 1]) {
            const pose = poseOf(look, anim, t, charge);
            for (const [name, value] of Object.entries(pose)) {
              if (typeof value === 'number') expect(Number.isFinite(value), `${body}/${anim}/${t}/${name}`).toBe(true);
            }
            expect(pose.sx).toBeGreaterThan(0);
            expect(pose.sy).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('전조는 0.1초 안에 다 올라온다', () => {
    const pose = poseOf(hen, 'windup', 0.1);
    expect(pose.alert).toBeGreaterThan(0.95);
    expect(pose.ruff).toBeGreaterThan(0.95);
    expect(pose.crouch).toBeGreaterThan(0.6);
    // 가만히 있을 때는 긴장 표시가 없다
    expect(poseOf(hen, 'idle', 0.1).alert).toBe(0);
  });

  it('울음은 모은 힘만큼 세진다', () => {
    const soft = poseOf(hen, 'crow', 0.5, 0);
    const loud = poseOf(hen, 'crow', 0.5, 1);
    expect(loud.wattle).toBeGreaterThan(soft.wattle);
    expect(loud.puff).toBeGreaterThan(soft.puff);
    expect(soft.cry).toBe(0);
  });

  it('등장이 끝나면 땅 위에 온전히 서 있다', () => {
    for (const body of BODIES) {
      const pose = poseOf({ body, size: 30, palette: { body: P.henWhite } }, 'spawn', SPAWN_TIME + 0.2);
      expect(pose.sink).toBeCloseTo(0, 5);
      expect(pose.rootY).toBeCloseTo(0, 5);
      expect(pose.drop).toBeCloseTo(0, 5);
    }
  });
});

describe('그림이 차지하는 자리', () => {
  it('네모는 발(원점)을 품고 크기를 따라 커진다', () => {
    for (const body of BODIES) {
      const small = chickenBounds({ body, size: 20, palette: { body: P.henWhite } });
      const big = chickenBounds({ body, size: 40, palette: { body: P.henWhite } });
      expect(small.x0).toBeLessThan(0);
      expect(small.x1).toBeGreaterThan(0);
      expect(small.y0).toBeLessThan(-0.9 * 20);
      expect(small.y1).toBeGreaterThan(0);
      // 작은 닭은 먹선 몫의 여유가 조금 더 붙는다: 두 배보다 살짝 작거나 같다
      expect(big.x0).toBeLessThanOrEqual(small.x0 * 2 * 0.9);
      expect(big.x0).toBeGreaterThanOrEqual(small.x0 * 2);
      expect(big.y0).toBeGreaterThanOrEqual(small.y0 * 2);
    }
  });

  it('동작을 알려 주면 네모가 더 커지지 않는다', () => {
    const all = chickenBounds(hen);
    for (const anim of ANIMS) {
      const one = chickenBounds(hen, anim);
      expect(one.x0).toBeGreaterThanOrEqual(all.x0);
      expect(one.y0).toBeGreaterThanOrEqual(all.y0);
      expect(one.x1).toBeLessThanOrEqual(all.x1);
      expect(one.y1).toBeLessThanOrEqual(all.y1);
    }
  });

  it('긴 장신구와 기운은 네모를 넓힌다', () => {
    const plain = chickenBounds(hen, 'idle');
    expect(chickenBounds({ ...hen, extras: [{ kind: 'skewer' }] }, 'idle').x1).toBeGreaterThan(plain.x1);
    expect(chickenBounds({ ...hen, aura: { kind: 'dawn', color: P.dawn } }, 'idle').y0).toBeLessThan(plain.y0);
    expect(chickenBounds({ ...hen, tail: 'long' }, 'idle').x0).toBeLessThan(plain.x0);
  });
});

describe('목록', () => {
  it('탄 23가지 · 장신구 24가지 · 기운 7가지가 빠짐없이 있다', () => {
    expect(new Set(BULLET_SHAPES).size).toBe(23);
    expect(new Set(EXTRA_KINDS).size).toBe(24);
    expect(new Set(AURA_KINDS).size).toBe(7);
  });

  it('탄의 그림은 반지름보다 넉넉하고, 굵은 테는 더 넓다', () => {
    for (const shape of BULLET_SHAPES) {
      for (const team of [0, 1] as const) {
        const reach = bulletReach({ shape }, team, 6);
        expect(reach).toBeGreaterThanOrEqual(6);
        expect(reach).toBeLessThan(6 * 6);
        expect(bulletReach({ shape }, team, 6, true)).toBeGreaterThanOrEqual(reach);
      }
    }
  });

  it('큰 닭은 굽지 않는다는 금은 96이다', () => {
    expect(BAKE_MAX_SIZE).toBe(96);
  });
});

describe('붓의 떨림', () => {
  it('씨앗이 같으면 늘 같은 값, 0과 1 사이', () => {
    for (let i = 0; i < 200; i++) {
      const v = kit.hash2(i, 77);
      expect(v).toBe(kit.hash2(i, 77));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    const a = kit.jitter([0, 0, 1, 0, 1, 1, 0, 1], 0.05, 9);
    expect(a).toEqual(kit.jitter([0, 0, 1, 0, 1, 1, 0, 1], 0.05, 9));
    expect(a).not.toEqual(kit.jitter([0, 0, 1, 0, 1, 1, 0, 1], 0.05, 10));
  });

  it('먹선은 크기를 따라 굵어지되 훨씬 천천히 굵어진다', () => {
    const small = kit.inkWeight(20);
    const big = kit.inkWeight(200);
    expect(big).toBeGreaterThan(small);
    expect(big / small).toBeLessThan(3.2);
  });
});
