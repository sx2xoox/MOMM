import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 갈라졌는가(한 번만 갈라진다) */
const SPLIT = 'ssangnan_split';
/** 둘째 머리가 혼불을 놓는 쪽(겨눈 쪽에서 비킨 각도) */
const WISP_SIDE = [1.2, -1.2, 1.2];

function wisp(e: Enemy, ctx: EnemyCtx, k: number): void {
  ctx.shoot(e, { proj: 'eb.wisp', angle: ctx.aim(e) + WISP_SIDE[k]!, speed: 120, damage: 8, life: 4.5 });
}

/**
 * 엇박. 머리 하나는 빠른 모이알 세 발을 0.4초마다 다섯 번(쏠 때마다 다시 겨눈다), 머리 둘은 0.2 · 1.0 · 1.8초에
 * 옆으로 혼불 하나씩. 빠른 세 발은 옆으로 걸으면 빗나가고, 느린 혼불은 옆에서 돌아 들어온다.
 * 혼불은 4.5초 뒤 꺼지고 소품에 막힌다. 석순을 사이에 두면 된다.
 */
function* offbeat(e: Enemy, ctx: EnemyCtx): Script {
  ctx.pattern(e, { shape: 'aimed', proj: 'eb.pellet', count: 3, spread: 0.3, speed: 230, damage: 7, repeat: 5, interval: 0.4 });
  yield 0.2;
  wisp(e, ctx, 0);
  yield 0.8;
  wisp(e, ctx, 1);
  yield 0.8;
  wisp(e, ctx, 2);
  yield 0.2;
}

/** 쌍란. 삼경의 사냥감. 머리 둘이 박자를 달리해 쏜다. 반쯤 잡으면 덜 깬 반숙 둘이 굴러 나온다. */
export default defineEnemy({
  id: 'ssangnan',
  name: { ko: '쌍란' },
  blurb: { ko: '노른자가 둘이다. 생각도 둘이라 손발이 안 맞는다.' },
  lore: [{ ko: '한 껍데기에서 둘이 깨려다 말았다.' }, { ko: '금이 가면 덜 깬 것들이 따로 굴러 나온다.' }],
  tier: 'elite',
  look: {
    body: 'egg',
    size: 60,
    palette: { body: P.henCream, mark: P.henBrown },
    comb: 'twin',
    tail: 'none',
    eye: 'crazed',
    beak: 'short',
    pattern: 'speckled',
    extras: [
      { kind: 'secondHead', amount: 0.8 },
      { kind: 'crack', amount: 0.5 },
    ],
    gait: 0.3,
  },
  hp: 500,
  speed: 54,
  radius: 26,
  mass: 5,
  touch: 12,
  xp: 40,
  move: { kind: 'chase' },
  attacks: [
    // 엇박 (글로 읽는 공격)
    { kind: 'script', cooldown: 6, warmup: 1.5, range: [0, 560], windup: 0.6, recover: 0.6, run: offbeat },
    // 굴러 박기
    { kind: 'charge', cooldown: 6, range: [160, 440], windup: 0.65, speed: 500, dist: 380, damage: 14, recover: 0.6 },
  ],
  // 갈라짐: 체력이 절반 아래로 처음 내려간 때, 가는 쪽에 수직으로 ±60 자리에 반숙 둘. 반숙은 쌍란의 무리에 든다
  // (대장이 될 수 없는 닭이라 쌍란이 쓰러져도 물려받지 않는다). 생김새는 바꾸지 못해 금은 처음부터 그려져 있다.
  onHurt(e, ctx) {
    if (e.data[SPLIT] === 1 || e.hp <= 0 || e.hp > e.maxHp * 0.5) return;
    e.data[SPLIT] = 1;
    const v = Math.hypot(e.vx, e.vy);
    const a = v > 1 ? Math.atan2(e.vy, e.vx) : ctx.aim(e);
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const opts = e.flockId >= 0 ? { flockId: e.flockId, hpMul: 0.6 } : { hpMul: 0.6 };
    for (const side of [1, -1]) ctx.spawn('bansuk', e.x + nx * 60 * side, e.y + ny * 60 * side, opts);
    ctx.fx('shell', e.x, e.y, { n: 10 });
    ctx.fx('ring', e.x, e.y, { c: P.dawn, s: 80 });
  },
});
