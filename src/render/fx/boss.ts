/**
 * 우두머리의 연출. 단계가 있다 — 조짐, 한 박자, 터짐.
 * 꼴은 같은 말을 쓴다: 평평한 고리, 먹 자국, 깃털. 다만 크고, 멈춤이 길고, 화면 밖에서도 그린다.
 * 우두머리마다 다른 연출은 그 우두머리의 콘텐츠가 따로 부른다. 여기는 누구에게나 깔리는 바탕이다.
 */
import { TAU } from '@/core/math';
import type { Color } from '../look';
import { mix, P } from '../palette';
import type { BurstSpec } from '../particles';
import { clamp, DUST, embers, feathers, puff } from './_kit';
import { defineFx, type FxApi } from './registry';

const PLUMES: readonly Color[] = [P.henBlack, P.henRust, P.comb, P.henCream];
const WARM: readonly Color[] = [P.vermilion, P.persimmon, P.paperLit];
const STAR: BurstSpec = { size: [18, 26], z: [20, 20], life: [0.16, 0.22] };

const RAIN: BurstSpec = { speed: [6, 50], up: [-60, -10], z: [50, 170], size: [10, 16], life: [1.5, 2.4], color: PLUMES };
const SLAM_DUST: BurstSpec = { speed: [120, 300], size: [9, 16], life: [0.4, 0.7], squash: 0.55 };
/** 알 몸(무정란 같은)은 깃이 없다: 깃 대신 껍데기 조각이 튄다 */
const SHELL_BITS: BurstSpec = { speed: [60, 200], up: [100, 250], z: [10, 40], scatter: 10 };

/** 쓰러지는 연출이 아무리 길어도 이 안에 끝난다(엔진의 DEATH_MAX 8초 + 여유) */
const REMAINS_WATCH = 10;
/** 식은 국물: 더운 빛이 빠진 어두운 잿빛 (남는 자국은 살아 있는 불로 읽히면 안 된다) */
const COLD_BROTH: Color = mix(P.ashDark, P.ink, 0.55);

/**
 * 남는 자국: 엔진이 쓰러진 몸을 걷는 순간 그 자리에 바닥 자국을 남긴다(몸이 사라진 뒤에도 무엇이 쓰러졌는지 보이게).
 * 몸은 그 전에 땅에 가라앉는다(콘텐츠의 sinkAway). 어미는 쓰러지지 않고 도로 앉으므로 자국 대신, 앉은 자리에
 * 날개 밑의 빛이 한 번 천천히 번졌다 사그라들고 솜털 몇 올이 내려앉는다(몸이 툭 꺼지는 것이 빛에 묻힌다)
 */
function remains(fx: FxApi, bossId: string, x: number, y: number, R: number, rad: number, facing: number, body: Color, wing: Color, egg: boolean): void {
  const spot = (n: number, kind: 'feather' | 'shell' | 'ash', color: Color, spread: number, size: [number, number]): void => {
    for (let i = 0; i < n; i++) {
      const a = fx.rng.angle();
      const d = R * spread * Math.sqrt(fx.rng.next());
      fx.decal(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, kind, { size: fx.rng.range(size[0], size[1]), color });
    }
  };
  switch (bossId) {
    case 'eomi':
      fx.light(x, y - R * 0.3, R * 5, P.dawn, 0.6, 1.6);
      feathers(fx, x, y - R * 0.8, fx.count(6, 3), P.henCream, 0.9, 0.6);
      return;
    case 'gajjabonghwang':
      fx.decal(x, y, 'scorch', { size: R * 0.9 });
      fx.decal(x, y, 'ash', { size: R * 0.75 });
      spot(4, 'ash', P.ashDark, 0.8, [R * 0.15, R * 0.3]);
      return;
    case 'gamasot': {
      // 솥이 잠기면 쏟은 국물도 식었다. 기울 때 몸 옆(몸 가장자리 + 40, 콘텐츠의 cool)에 쏟은 감빛 국물을
      // 식은 국물 웅덩이와 그을음으로 덮고 재를 흩는다 — 더운 빛이 남으면 아직 끓는 자리로 읽힌다. 마지막 김이 한 번 오른다
      const sx = x + facing * (rad + 40);
      const sy = y + 18;
      fx.decal(x, y, 'scorch', { size: R * 0.7 });
      fx.decal((x + sx) * 0.5 + facing * 12, sy - 4, 'puddle', { size: rad + 34, color: COLD_BROTH });
      fx.decal(sx, sy, 'scorch', { size: 42 });
      for (let i = 0; i < 5; i++) {
        const a = fx.rng.angle();
        const d = (rad + 20) * Math.sqrt(fx.rng.next());
        fx.decal(sx - facing * rad * 0.4 + Math.cos(a) * d, sy + Math.sin(a) * d * 0.5, 'ash', { size: fx.rng.range(R * 0.14, R * 0.24), color: P.ash });
      }
      puff(fx, sx, sy - 8, fx.count(6, 3), 1.8, P.ash);
      return;
    }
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
// 마지막 한 방의 한 박자만 누구에게나 같다: 종이 고리, 흰 번쩍임, 짧은 멈춤, 맞은 자리에서 한 줌의 깃(알 몸이면 껍데기).
// 그 뒤의 2–3초는 우두머리마다의 쓰러지는 연출(콘텐츠의 death)이 맡는다 — 여기서 깃 · 먹을 더 터뜨리면 열두 죽음이 다 같아 보인다.
// 몸이 걷히는 순간 그 자리에 바닥 자국(remains)을 남겨 조용한 마지막 장면이 된다
defineFx(
  'bossDeath',
  (ev, fx) => {
    const s = clamp(ev.s ?? 3.5, 2, 7);
    const R = 30 * s;
    const id = ev.id ?? -1;
    const x = ev.x;
    const y = ev.y;
    const egg = eggBody(fx, id);
    const e = id >= 0 ? fx.world.getEnemy(id) : null;
    const plume: Color = e ? e.def.look.palette.body : P.henBrown;
    const wingC: Color = e ? (e.def.look.palette.wing ?? plume) : P.henBlack;
    // 어미는 쓰러지지 않고 해알 위에 도로 앉는다: 고리와 멈춤 없이 솜털 몇 올만
    const calm = ev.str === 'eomi';

    // 몸이 걷히는 순간을 지켜보다가 그 자리에 자국을 남긴다
    {
      const bossId = ev.str ?? '';
      let lx = x;
      let ly = y;
      let facing = 1;
      let rad = e ? e.radius : R * 0.6;
      let body: Color = plume;
      let wing: Color = wingC;
      fx.run(REMAINS_WATCH, (_t, _dt, f) => {
        const o = f.world.getEnemy(id);
        if (o && !o.dead) {
          lx = o.x;
          ly = o.y;
          facing = o.facing;
          rad = o.radius;
          body = o.def.look.palette.body;
          wing = o.def.look.palette.wing ?? body;
          return true;
        }
        remains(f, bossId, lx, ly, R, rad, facing, body, wing, egg !== null);
        return false;
      });
    }

    if (calm) {
      feathers(fx, x, y - R * 0.6, fx.count(5, 3), P.henCream, 1.1, 0.8);
      fx.light(x, y, R * 6, P.paperLit, 0.5, 0.6);
      return;
    }
    fx.ring(x, y, R * 3, P.paper, { hard: true, life: 0.4, width: 8 });
    fx.ring(x, y, R * 4.6, P.vermilion, { dry: true, life: 0.55, width: 4, from: R * 1.2, delay: 0.05 });
    impactLines(fx, x, y - R * 0.4, 8, R * 1.6, R * 2.6);
    fx.flash(P.white, 0.3, 0.22);
    fx.light(x, y, R * 6, P.paperLit, 0.8, 0.45);
    fx.freeze(0.1);
    fx.shake(0.55);
    // 맞은 자리에서 한 줌. 제 몸빛이라 누가 쓰러졌는지 읽힌다
    if (egg !== null) {
      SHELL_BITS.scatter = R * 0.4;
      fx.burst('shell', x, y - R * 0.6, fx.count(12, 6), SHELL_BITS, egg);
    } else {
      feathers(fx, x, y - R * 0.5, fx.count(8, 4), plume, 1.8, 1.4);
      feathers(fx, x, y - R * 0.5, fx.count(4, 2), wingC, 1.6, 1.2);
    }
    fx.burst('star', x, y - R * 0.6, 1, STAR, P.white);
  },
  { always: true, max: 2 },
);
