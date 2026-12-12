import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 획 하나: [길이, 세로 어긋남] */
type Stroke = readonly [number, number];

/** 표적이 선 자리(눈길을 끄는 아군이면 그 자리). 표적이 없으면 제자리 */
function spot(e: Enemy, ctx: EnemyCtx): { x: number; y: number } {
  const d = ctx.distToTarget(e);
  if (!Number.isFinite(d)) return { x: e.x, y: e.y };
  const a = ctx.aim(e);
  return { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
}

/** 글자 하나를 쓴다. 획은 가로 선 장판이고, 쓰는 틱에 표적이 선 자리(P)를 가운데로 둔다 */
function write(e: Enemy, ctx: EnemyCtx, strokes: readonly Stroke[], delay: number): void {
  const p = spot(e, ctx);
  for (const [len, dy] of strokes) {
    ctx.zone(e, {
      x: p.x - len / 2,
      y: p.y + dy,
      angle: 0,
      shape: { kind: 'line', len, width: 46 },
      visual: 'ink',
      color: P.cinnabar,
      delay,
      duration: 0,
      damage: 14,
    });
  }
}

const ONE: readonly Stroke[] = [[520, 0]];
const TWO: readonly Stroke[] = [
  [380, -70],
  [520, 70],
];
const THREE: readonly Stroke[] = [
  [440, -110],
  [360, 0],
  [520, 110],
];

/**
 * 받아쓰기. 바닥에 一 二 三 을 쓴다. 글자마다 표적이 선 자리를 다시 잡는다.
 * 一 은 밤손님을 지나가니 위아래로 35 넘게 비킨다. 二 는 밤손님을 사이에 두니 가만히 서 있으면 산다(빈 띠 94).
 * 三 은 가운데 획이 밤손님을 지나가니 55쯤 비켜 획 사이(빈 띠 64)에 선다. 훈장은 쓰는 동안 서 있는다.
 */
function* dictation(e: Enemy, ctx: EnemyCtx): Script {
  write(e, ctx, ONE, 0.75);
  yield 1.2;
  write(e, ctx, TWO, 0.7);
  yield 1.15;
  write(e, ctx, THREE, 0.65);
  yield 0.65;
}

/** 훈장. 사경의 사냥감. 바닥에 글을 쓴다. 획 사이에 서면 산다. 학동을 불러 둘레에 줄을 세운다. */
export default defineEnemy({
  id: 'hunjang',
  name: { ko: '훈장' },
  blurb: { ko: '글을 가르친다. 매로 가르친다.' },
  lore: [{ ko: '하늘 천, 따 지까지는 말로 한다.' }, { ko: '그다음부터는 바닥에 쓴다. 비켜서 읽어야 한다.' }],
  tier: 'elite',
  look: {
    body: 'rooster',
    size: 56,
    palette: { body: P.henWhite, tail: P.henGrey },
    comb: 'single',
    wattle: true,
    tail: 'long',
    eye: 'angry',
    beak: 'long',
    pattern: 'solid',
    extras: [
      { kind: 'gat', color: P.henBlack, amount: 0.9 },
      { kind: 'scarf', color: P.paperAged },
    ],
    gait: 0.2,
  },
  hp: 430,
  speed: 58,
  radius: 22,
  mass: 4,
  touch: 12,
  xp: 40,
  move: { kind: 'keepRange', min: 240, max: 380 },
  attacks: [
    // 받아쓰기 (글로 읽는 공격)
    { kind: 'script', cooldown: 9, warmup: 3, range: [0, 560], windup: 0.8, recover: 0.6, run: dictation },
    // 소집: 학동은 훈장 둘레에 줄을 선다(학동의 서열 규칙)
    { kind: 'summon', enemy: 'hakdong', count: 6, max: 12, cooldown: 10, warmup: 2, windup: 0.6, recover: 0.4 },
    // 회초리: 각도는 엔진이 겨눈 쪽으로 잡는다
    {
      kind: 'zone',
      at: 'self',
      cooldown: 3.5,
      range: [0, 150],
      windup: 0.45,
      recover: 0.5,
      zone: { shape: { kind: 'cone', r: 150, arc: 1.6 }, visual: 'slam', delay: 0.55, duration: 0, damage: 14 },
    },
  ],
});
