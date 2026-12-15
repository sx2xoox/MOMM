import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

const TAU = Math.PI * 2;
/** 발자국이 터지기까지 */
const STEP_T = [0.6, 0.85, 1.1];
/** 발자국 하나에서 퍼지는 불씨 셋: 바깥쪽과 그 양옆 120° */
const EMBER_TURN = [0, 2.09, 4.19];

/** 표적이 선 자리(눈길을 끄는 아군이면 그 자리). 표적이 없으면 제자리 */
function spot(e: Enemy, ctx: EnemyCtx): { x: number; y: number } {
  const d = ctx.distToTarget(e);
  if (!Number.isFinite(d)) return { x: e.x, y: e.y };
  const a = ctx.aim(e);
  return { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
}

/**
 * 세 발. 표적이 선 자리 둘레 100 에 발자국 셋을 찍는다(반지름 70, 0.6 · 0.85 · 1.1초에 터진다).
 * 셋 사이 한가운데(반지름 30)는 어느 원에도 들지 않는다. 제자리에 서 있으면 산다.
 * 발자국이 터질 때마다 그 자리에서 불씨 셋이 퍼지되, 한가운데에서 86 안으로는 지나가지 않는다. 놀라서 뛰면 발자국을 밟는다.
 */
function* threeFeet(e: Enemy, ctx: EnemyCtx): Script {
  const p = spot(e, ctx);
  const th = ctx.rng.angle();
  const feet: Array<{ x: number; y: number; a: number }> = [];
  for (let k = 0; k < 3; k++) {
    const a = th + (TAU * k) / 3;
    const f = { x: p.x + Math.cos(a) * 100, y: p.y + Math.sin(a) * 100, a };
    feet.push(f);
    ctx.zone(e, { x: f.x, y: f.y, shape: { kind: 'circle', r: 70 }, visual: 'slam', color: P.dawn, delay: STEP_T[k]!, duration: 0, damage: 14 });
  }
  let t = 0;
  for (let k = 0; k < 3; k++) {
    yield STEP_T[k]! - t;
    t = STEP_T[k]!;
    const f = feet[k]!;
    for (const turn of EMBER_TURN) ctx.shoot(e, { proj: 'eb.ember', x: f.x, y: f.y, angle: f.a + turn, speed: 140, damage: 7, range: 380 });
  }
}

/** 삼족계. 오경의 사냥감. 발자국 셋을 찍는다. 셋 사이 한가운데는 비어 있다. 세 발로 걷는다(날지 않는다). */
export default defineEnemy({
  id: 'samjokgye',
  name: { ko: '삼족계' },
  blurb: { ko: '다리가 셋이다. 까마귀는 아니다.' },
  lore: [{ ko: '해 속에 산다는 세 발 까마귀를 흉내 낸다.' }, { ko: '셋째 다리가 어디서 났는지는 말하지 않는다.' }],
  tier: 'elite',
  look: {
    body: 'rooster',
    size: 60,
    palette: { body: P.henBlack, tail: P.persimmon, mark: P.inkSoft, eye: P.dawn },
    comb: 'flame',
    wattle: true,
    tail: 'flame',
    eye: 'glow',
    beak: 'hook',
    pattern: 'charred',
    extras: [
      { kind: 'spurs', amount: 0.8 },
      { kind: 'halo', color: P.dawn, amount: 1 },
    ],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.7,
  },
  hp: 480,
  speed: 78,
  radius: 24,
  mass: 4,
  touch: 13,
  xp: 40,
  move: { kind: 'orbit', radius: 260 },
  resist: { fire: 0.4 },
  attacks: [
    // 세 발 (글로 읽는 공격)
    { kind: 'script', cooldown: 6.5, warmup: 2, range: [0, 560], windup: 0.6, recover: 0.5, run: threeFeet },
    // 깃 날리기
    {
      kind: 'shoot',
      cooldown: 3.2,
      range: [160, 520],
      windup: 0.45,
      recover: 0.3,
      pattern: { shape: 'aimed', proj: 'eb.feather', count: 3, spread: 0.5, speed: 320, damage: 8, repeat: 3, interval: 0.3 },
    },
    // 해 흉내
    { kind: 'crow', cooldown: 16, warmup: 8, range: [0, 620], windup: 0.7, charge: 4, radius: 360, damage: 20, buff: 0.4 },
  ],
});
