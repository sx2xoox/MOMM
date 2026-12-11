/**
 * 우두머리의 연출. 단계가 있다 — 조짐, 한 박자, 터짐.
 * 꼴은 같은 말을 쓴다: 평평한 고리, 먹 자국, 깃털. 다만 크고, 멈춤이 길고, 화면 밖에서도 그린다.
 * 우두머리마다 다른 연출은 그 우두머리의 콘텐츠가 따로 부른다. 여기는 누구에게나 깔리는 바탕이다.
 */
import { TAU } from '@/core/math';
import type { Color } from '../look';
import { P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, DUST, embers, feathers, splat } from './_kit';
import { defineFx, type FxApi } from './registry';

const PLUMES: readonly Color[] = [P.henBlack, P.henRust, P.comb, P.henCream];
const WARM: readonly Color[] = [P.vermilion, P.persimmon, P.paperLit];
const STAR: BurstSpec = { size: [18, 26], z: [20, 20], life: [0.16, 0.22] };

const RAIN: BurstSpec = { speed: [6, 50], up: [-60, -10], z: [50, 170], size: [10, 16], life: [1.5, 2.4], color: PLUMES };
const SLAM_DUST: BurstSpec = { speed: [120, 300], size: [9, 16], life: [0.4, 0.7], squash: 0.55 };
const BOSS_SMOKE: BurstSpec = { speed: [40, 220], size: [12, 24], life: [0.7, 1.3], z: [6, 30] };
const ASH_RAIN: BurstSpec = { speed: [4, 30], up: [-30, 0], z: [60, 200], life: [1.6, 2.6], color: [P.ash, P.ashDark, P.paperShade] };
/** 알 몸(무정란 같은)은 깃이 없다: 깃 대신 껍데기 조각이 튄다 */
const SHELL_BITS: BurstSpec = { speed: [60, 200], up: [100, 250], z: [10, 40], scatter: 10 };
const SHELL_BIG: BurstSpec = { speed: [90, 320], up: [140, 320], z: [20, 70], size: [6, 12] };

/** 쓰러지는 연출이 아무리 길어도 이 안에 끝난다(엔진의 DEATH_MAX 8초 + 여유) */
const REMAINS_WATCH = 10;

/**
 * 남는 자국: 엔진이 쓰러진 몸을 걷는 순간 그 자리에 바닥 자국을 남긴다(몸이 사라진 뒤에도 무엇이 쓰러졌는지 보이게).
 * 몸은 그 전에 땅에 가라앉는다(콘텐츠의 sinkAway). 어미는 쓰러지지 않고 도로 앉으므로 남기지 않는다
 */
function remains(fx: FxApi, bossId: string, x: number, y: number, R: number, facing: number, body: Color, wing: Color, egg: boolean): void {
  const spot = (n: number, kind: 'feather' | 'shell' | 'ash', color: Color, spread: number, size: [number, number]): void => {
    for (let i = 0; i < n; i++) {
      const a = fx.rng.angle();
      const d = R * spread * Math.sqrt(fx.rng.next());
      fx.decal(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, kind, { size: fx.rng.range(size[0], size[1]), color });
    }
  };
  switch (bossId) {
    case 'eomi':
      return;
    case 'gajjabonghwang':
      fx.decal(x, y, 'scorch', { size: R * 0.9 });
      fx.decal(x, y, 'ash', { size: R * 0.75 });
      spot(4, 'ash', P.ashDark, 0.8, [R * 0.15, R * 0.3]);
      return;
    case 'gamasot':
      fx.decal(x, y, 'scorch', { size: R * 0.7 });
      fx.decal(x + facing * R * 0.6, y + 6, 'puddle', { size: R * 0.55, color: P.batter });
      spot(3, 'ash', P.ash, 0.5, [R * 0.12, R * 0.2]);
      return;
    case 'dalgyalgwisin':
      spot(5, 'shell', P.henWhite, 0.6, [R * 0.12, R * 0.22]);
      return;
    default:
      if (egg) {
        spot(7, 'shell', body, 0.7, [R * 0.12, R * 0.24]);
        return;
      }
      spot(bossId === 'huindak' ? 8 : 5, 'feather', body, 0.6, [R * 0.12, R * 0.2]);
      spot(3, 'feather', wing, 0.7, [R * 0.1, R * 0.17]);
  }
}

/** 쓰러지는 우두머리가 알 몸인가(그때 몸의 색도) */
function eggBody(fx: FxApi, id: number): Color | null {
  const e = fx.world.getEnemy(id);
  return e && e.def.look.body === 'egg' ? e.def.look.palette.body : null;
}

/** 충격선: 한가운데서 뻗는 짧은 붓질들 */
function impactLines(fx: FxApi, x: number, y: number, n: number, near: number, far: number): void {
  const turn = fx.rng.angle();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU + fx.rng.range(-0.1, 0.1);
    fx.beam(x, y, a, fx.rng.range(near, far), i & 1 ? P.paper : P.vermilion, { width: i & 1 ? 3 : 6, life: 0.2 + 0.08 * fx.rng.next() });
  }
}

// ── 나타난다 ──
defineFx(
  'bossIntro',
  (ev, fx) => {
    const s = clamp(ev.s ?? 3.5, 2, 7);
    const R = 30 * s;
    const x = ev.x;
    const y = ev.y;
    // 조짐: 고리가 설 자리로 좁혀 들고, 깃이 먼저 내린다
    fx.ring(x, y, R * 0.6, P.paper, { from: R * 5, life: 0.8, dry: true, width: 4 });
    fx.ring(x, y, R * 0.5, P.vermilion, { from: R * 3.6, life: 0.66, width: 5, delay: 0.24 });
    RAIN.scatter = R * 2.6;
    let acc = 0;
    fx.run(0.85, (_t, dt, f) => {
      acc += dt * 30 * (f.load > 0.7 ? 0.4 : 1);
      while (acc >= 1) {
        acc -= 1;
        f.burst('feather', x, y, 1, RAIN);
      }
    });
    // 한 박자 뒤에 내려앉는다
    fx.after(0.9, (f) => {
      f.ring(x, y, R * 5.4, P.vermilion, { hard: true, life: 0.5, width: 12, from: R * 0.6 });
      f.ring(x, y, R * 7.6, P.paper, { dry: true, life: 0.75, width: 4, delay: 0.06 });
      impactLines(f, x, y, 12, R * 2.2, R * 3.8);
      SLAM_DUST.scatter = R * 0.9;
      f.burst('dust', x, y + R * 0.3, f.count(18, 8), SLAM_DUST, DUST);
      f.decal(x, y, 'crack', { size: R * 1.5 });
      f.flash(P.vermilion, 0.22, 0.35);
      f.light(x, y, R * 8, P.persimmon, 0.9, 0.5);
      f.freeze(0.06);
      f.shake(0.75);
    });
  },
  { always: true, max: 2 },
);

// ── 단계가 넘어간다 ──
defineFx(
  'bossPhase',
  (ev, fx) => {
    const e = ev.id === undefined ? null : fx.world.getEnemy(ev.id);
    const R = clamp((e ? e.radius : 56) * 1.6, 60, 220);
    const x = ev.x;
    const y = ev.y;
    fx.ring(x, y, R * 3.4, P.vermilion, { hard: true, life: 0.42, width: 10, from: R * 0.5 });
    fx.ring(x, y, R * 4.8, P.paper, { dry: true, life: 0.62, width: 3.5, delay: 0.07 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.6;
      fx.flare(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.55, R * 1.5, i & 1 ? P.persimmon : P.vermilion, {
        life: 0.5,
        width: R * 0.2,
        delay: 0.04 * i,
      });
    }
    feathers(fx, x, y, fx.count(12, 5), P.henBlack, 2.4, 1.7);
    feathers(fx, x, y, fx.count(7, 3), P.comb, 1.6, 1.9);
    embers(fx, x, y, fx.count(18, 6), WARM, 2.2, R);
    fx.flash(P.vermilion, 0.2, 0.3);
    fx.light(x, y, R * 6, P.vermilion, 0.9, 0.45);
    fx.freeze(0.06);
    fx.shake(0.55);
  },
  { always: true, max: 2 },
);

// ── 쓰러진다 ──
defineFx(
  'bossDeath',
  (ev, fx) => {
    const s = clamp(ev.s ?? 3.5, 2, 7);
    const R = 30 * s;
    const id = ev.id ?? -1;
    let x = ev.x;
    let y = ev.y;
    const egg = eggBody(fx, id);
    // 어미는 쓰러지지 않고 해알 위에 도로 앉는다: 깃이 터지고 먹이 튀는 마무리 대신 솜털이 내려앉는 조용한 끝
    const calm = ev.str === 'eomi';
    fx.ring(x, y, R * 3, P.paper, { hard: true, life: 0.4, width: 8 });

    // 몸이 걷히는 순간을 지켜보다가 그 자리에 자국을 남긴다
    {
      const bossId = ev.str ?? '';
      let lx = x;
      let ly = y;
      let facing = 1;
      let body: Color = P.henBrown;
      let wing: Color = P.henBlack;
      fx.run(REMAINS_WATCH, (_t, _dt, f) => {
        const e = f.world.getEnemy(id);
        if (e && !e.dead) {
          lx = e.x;
          ly = e.y;
          facing = e.facing;
          body = e.def.look.palette.body;
          wing = e.def.look.palette.wing ?? body;
          return true;
        }
        remains(f, bossId, lx, ly, R, facing, body, wing, egg !== null);
        return false;
      });
    }
    fx.flash(P.white, 0.3, 0.22);
    if (!calm) {
      fx.freeze(0.1);
      fx.shake(0.6);
    }

    // 버티다 무너진다: 몸 여기저기서 깃과 먹이 터져 나온다. 갈수록 잦아진다
    let wait = 0;
    let beat = 0;
    fx.run(1.3, (t, dt, f) => {
      const e = f.world.getEnemy(id);
      if (e) {
        x = e.x;
        y = e.y;
      }
      wait -= dt;
      if (wait > 0) return;
      wait = 0.12 - 0.06 * (t / 1.3);
      beat++;
      const a = f.rng.angle();
      const d = R * f.rng.range(0.2, 0.9);
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * 0.7;
      if (calm) {
        if (beat % 2 === 0) feathers(f, px, py - R * 0.3, f.count(2, 1), P.henCream, 1.1, 0.9);
        return;
      }
      if (egg !== null) {
        f.burst('shell', px, py - R * 0.4, f.count(4, 2), SHELL_BITS, f.rng.next() < 0.6 ? egg : P.paperShade);
      } else {
        feathers(f, px, py, f.count(4, 2), f.rng.pick(PLUMES), 2, 1.3);
      }
      f.burst('star', px, py - 14, 1, STAR, P.white);
      if (beat % 2 === 0) splat(f, px, py, 16 + f.rng.range(0, 10), 3);
      if (beat % 3 === 0) {
        f.ring(px, py, R * 0.9, P.vermilion, { life: 0.24, width: 3 });
        f.shake(0.16 + 0.3 * (t / 1.3));
      }
    });

    fx.after(1.32, (f) => {
      if (calm) {
        f.ring(x, y, R * 6, P.paper, { dry: true, life: 0.85, width: 5 });
        feathers(f, x, y - R * 0.4, f.count(8, 4), P.henCream, 1.4, 1.2);
        f.light(x, y, R * 7, P.paperLit, 0.7, 0.8);
        return;
      }
      f.ring(x, y, R * 6, P.vermilion, { hard: true, life: 0.55, width: 14, from: R * 0.5 });
      f.ring(x, y, R * 8.6, P.paper, { dry: true, life: 0.85, width: 5, delay: 0.08 });
      f.ring(x, y, R * 3.4, P.white, { life: 0.3, width: 6 });
      impactLines(f, x, y, 14, R * 2.6, R * 4.6);
      if (egg !== null) {
        SHELL_BIG.scatter = R * 0.6;
        f.burst('shell', x, y - R * 0.3, f.count(30, 10), SHELL_BIG, egg);
        f.burst('shell', x, y - R * 0.3, f.count(14, 6), SHELL_BIG, P.paperShade);
        for (let i = 0; i < 4; i++) {
          const a = f.rng.angle();
          const d = R * f.rng.range(0.5, 1.4);
          f.decal(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 'shell', { size: f.rng.range(14, 22), color: egg });
        }
      } else {
        for (let i = 0; i < PLUMES.length; i++) feathers(f, x, y, f.count(13, 5), PLUMES[i]!, 2.6, 2.2);
      }
      splat(f, x, y, 26, 10);
      for (let i = 0; i < 5; i++) {
        const a = f.rng.angle();
        const d = R * f.rng.range(1.1, 2.4);
        f.decal(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 'ink', { size: f.rng.range(16, 30) });
      }
      BOSS_SMOKE.scatter = R * 0.8;
      f.burst('smoke', x, y, f.count(14, 6), BOSS_SMOKE, P.inkSoft);
      embers(f, x, y, f.count(26, 8), WARM, 3, R);
      f.flash(P.white, 0.5, 0.5);
      f.light(x, y, R * 9, P.paperLit, 1, 0.6);
      f.freeze(0.08);
      f.shake(1);
      // 뒤끝: 재가 한동안 내린다
      ASH_RAIN.scatter = R * 3;
      let acc = 0;
      f.run(2.2, (_t, dt, g) => {
        acc += dt * 18 * (g.load > 0.7 ? 0.4 : 1);
        while (acc >= 1) {
          acc -= 1;
          g.burst('ash', x, y, 1, ASH_RAIN);
        }
      });
    });
  },
  { always: true, max: 2 },
);
