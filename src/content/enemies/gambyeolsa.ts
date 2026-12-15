import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/**
 * 감별. 감별사에서 표적 쪽으로 뻗은 금 하나를 사이에 두고 양쪽 반이 0.7초 차이로 터진다.
 * 전조가 차오르는 빠르기가 달라 어느 쪽이 먼저인지 보인다. 늦는 쪽에 섰다가 먼저 쪽이 터지면 금을 넘는다.
 * 금에서 옆으로 300 넘게 벗어나 있거나 감별사 등 뒤(120 너머)에 있으면 어느 쪽에도 들지 않는다.
 */
function* sort(e: Enemy, ctx: EnemyCtx): Script {
  const a = ctx.aim(e);
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const nx = -uy;
  const ny = ux;
  const s = ctx.rng.sign();
  const cx = e.x + ux * 200;
  const cy = e.y + uy * 200;
  const half = { kind: 'rect', w: 640, h: 300 } as const;
  ctx.zone(e, { x: cx + nx * s * 150, y: cy + ny * s * 150, angle: a, shape: half, visual: 'slam', delay: 0.9, duration: 0, damage: 16 });
  ctx.zone(e, { x: cx - nx * s * 150, y: cy - ny * s * 150, angle: a, shape: half, visual: 'slam', delay: 1.6, duration: 0, damage: 16 });
  yield 1.6;
}

/** 감별사. 삼경의 사냥감. 싸움터를 반으로 가른다. 먼저 치는 쪽을 읽고 건너간다. */
export default defineEnemy({
  id: 'gambyeolsa',
  name: { ko: '감별사' },
  blurb: { ko: '병아리를 좌우로 가른다. 기준은 말해 주지 않는다.' },
  lore: [{ ko: '하루에 만 마리를 가렸다고 한다.' }, { ko: '밤손님도 가른다. 왼쪽 아니면 오른쪽이다.' }],
  tier: 'elite',
  look: {
    body: 'tall',
    size: 58,
    palette: { body: P.henWhite },
    comb: 'single',
    tail: 'stub',
    eye: 'hollow',
    beak: 'short',
    pattern: 'solid',
    extras: [
      { kind: 'mask', color: P.paperLit },
      { kind: 'scarf', color: P.white },
    ],
    gait: 0.5,
  },
  hp: 440,
  speed: 60,
  radius: 22,
  mass: 4,
  touch: 12,
  xp: 40,
  move: { kind: 'keepRange', min: 260, max: 400 },
  attacks: [
    // 감별 (글로 읽는 공격)
    { kind: 'script', cooldown: 8, warmup: 3, range: [0, 600], windup: 0.8, recover: 0.8, run: sort },
    // 소집
    { kind: 'summon', enemy: 'byeongari', count: 6, max: 12, cooldown: 11, warmup: 1.5, windup: 0.6, recover: 0.4 },
    // 껍데기 벽: 벽 셋이 차례로 온다. 틈 자리는 벽마다 다르다
    {
      kind: 'shoot',
      cooldown: 4.5,
      range: [160, 520],
      windup: 0.55,
      recover: 0.3,
      pattern: { shape: 'wall', proj: 'eb.shard', count: 11, gap: 3, speed: 170, damage: 8, repeat: 3, interval: 0.7 },
    },
  ],
});
