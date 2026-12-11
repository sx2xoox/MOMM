import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 뛰기마다: 원의 반지름 · 전조(내려앉기까지) · 피해 · 내려앉은 뒤 쉬는 틈 */
const HOP_R = [64, 76, 112];
const HOP_T = [0.55, 0.5, 0.8];
const HOP_DMG = [12, 12, 18];
const HOP_REST = [0.15, 0.15, 0];
/** 한 번에 뛰는 가장 먼 거리 */
const HOP_MAX = 340;

/**
 * 삼단뛰기. 표적이 선 자리에 원을 깔고 그 원이 터지는 틱에 내려앉는다. 셋을 잇달아 뛴다.
 * 둘은 작고 빠르고, 셋째는 크고 늦다. 셋째 원이 뜨면 0.8초 안에 112 밖으로 나가고, 깃 고리의 틈에 선다.
 * 엔진의 도약(공중 상태)은 스크립트에서 쓰지 못한다. 날짐승(flying)이라 소품을 지나가고, 빠른 걸음으로 간다. 뛰는 동안에도 맞는다.
 */
function* tripleJump(e: Enemy, ctx: EnemyCtx): Script {
  for (let k = 0; k < 3; k++) {
    // 표적이 지금 선 자리. 340 넘으면 거기서 자른다
    let d = ctx.distToTarget(e);
    if (!Number.isFinite(d)) d = 0;
    d = Math.min(d, HOP_MAX);
    const a = ctx.aim(e);
    const tx = e.x + Math.cos(a) * d;
    const ty = e.y + Math.sin(a) * d;
    const delay = HOP_T[k]!;
    ctx.zone(e, { x: tx, y: ty, shape: { kind: 'circle', r: HOP_R[k]! }, visual: 'slam', delay, duration: 0, damage: HOP_DMG[k]! });
    // 수식어로 빨라진 외발이는 조금 일찍 닿아 기다린다
    const mul = d / delay / e.def.speed;
    const land = ctx.time + delay;
    ctx.setAnim(e, 'fly');
    while (ctx.time < land - 1e-6) {
      if (Math.hypot(tx - e.x, ty - e.y) <= 8) ctx.stop(e);
      else ctx.moveToward(e, tx, ty, mul);
      yield 0;
    }
    ctx.setAnim(e, 'attack');
    ctx.fx('dust', e.x, e.y, { s: 1.2 });
    ctx.fx('shake', e.x, e.y, { s: 0.3 });
    if (k === 2) ctx.pattern(e, { shape: 'ring', proj: 'eb.feather', count: 12, speed: 220, damage: 8 });
    const rest = HOP_REST[k]!;
    if (rest > 0) yield rest;
  }
}

/** 외발이. 쉬지 않고 뛴다. 내려앉는 자리만 보면 된다. 한 발로 소품을 뛰어넘는다(flying). */
export default defineEnemy({
  id: 'oebari',
  name: { ko: '외발이' },
  blurb: { ko: '다리 하나를 싸움판에 두고 왔다. 하나로 충분하다.' },
  lore: [{ ko: '판돈을 가장 많이 벌어 준 닭이다.' }, { ko: '주인은 다리 값도 쳐 주지 않았다.' }],
  tier: 'elite',
  look: {
    body: 'tall',
    size: 58,
    palette: { body: P.henBlack, wing: P.henRust, mark: P.henRust },
    comb: 'spike',
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'patchy',
    extras: [
      { kind: 'spurs', amount: 1 },
      { kind: 'bandana', color: P.vermilion },
    ],
    gait: 1,
  },
  hp: 400,
  speed: 90,
  radius: 22,
  mass: 3,
  touch: 13,
  xp: 40,
  move: { kind: 'hop', interval: 0.7, dist: 120 },
  flying: true,
  attacks: [
    // 날아차기
    { kind: 'leap', cooldown: 3.4, range: [140, 380], windup: 0.5, airtime: 0.6, radius: 70, damage: 14, maxDist: 360, recover: 0.35 },
    // 깃 날리기
    {
      kind: 'shoot',
      cooldown: 4,
      range: [180, 520],
      windup: 0.5,
      recover: 0.3,
      pattern: { shape: 'aimed', proj: 'eb.feather', count: 5, spread: 0.8, speed: 300, damage: 8 },
    },
    // 삼단뛰기 (글로 읽는 공격)
    { kind: 'script', cooldown: 10, warmup: 5, range: [0, 560], windup: 0.7, recover: 1, run: tripleJump },
  ],
});
