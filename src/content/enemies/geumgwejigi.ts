import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 빛살 수 · 빛살 사이 각도 · 빛살 사이 시간 */
const BEAMS = 8;
const STEP = 0.39;
const BEAT = 0.22;

/**
 * 궤 열기. 빛살 여덟이 0.22초 간격으로 한쪽에서 반대쪽으로 2.7 rad 를 훑는다. 넷째 빛살(1.46초)이 처음 겨눈 자리를 지난다.
 * 빛살 사이 틈은 300 거리에서 너비 77 이다. 훑어 오는 빛살이 터진 바로 뒤에 그 자리로 넘어 들어가면 된다(줄넘기다).
 * 가까울수록 틈이 좁고, 멀수록 넓다. 등 뒤 3.5 rad 는 처음부터 비어 있다. 금궤지기는 그동안 서 있는다.
 */
function* openChest(e: Enemy, ctx: EnemyCtx): Script {
  const dir = ctx.rng.sign();
  const a0 = ctx.aim(e) - dir * 1.17;
  for (let k = 0; k < BEAMS; k++) {
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      angle: a0 + dir * STEP * k,
      shape: { kind: 'line', len: 560, width: 40 },
      visual: 'beam',
      color: P.dawn,
      delay: 0.8 + BEAT * k,
      duration: 0,
      damage: 16,
    });
  }
  const end = ctx.time + 2.4;
  while (ctx.time < end - 1e-6) {
    ctx.stop(e);
    yield 0;
  }
}

/** 금궤지기. 사경의 사냥감. 궤를 열면 빛살이 부채처럼 훑는다. 훑는 쪽을 거슬러 넘는다. 등에 진 북을 금궤로 그린다. */
export default defineEnemy({
  id: 'geumgwejigi',
  name: { ko: '금궤지기' },
  blurb: { ko: '금궤를 지킨다. 열어 본 적은 없다.' },
  lore: [{ ko: '나뭇가지에 걸린 궤 밑에서 평생을 섰다.' }, { ko: '안에 든 것이 알인지 아이인지는 듣지 못했다.' }],
  tier: 'elite',
  look: {
    body: 'tall',
    size: 62,
    palette: { body: P.white, tail: P.white },
    comb: 'spike',
    wattle: true,
    tail: 'long',
    eye: 'angry',
    beak: 'hook',
    pattern: 'solid',
    extras: [
      { kind: 'armor', color: P.ash },
      { kind: 'helmet', color: P.ash },
      { kind: 'lidShield', color: P.ochre, amount: 0.8 },
      { kind: 'drum', color: P.ochre, amount: 0.7 },
    ],
    gait: 0.3,
  },
  hp: 560,
  speed: 52,
  radius: 26,
  mass: 6,
  touch: 14,
  xp: 40,
  move: { kind: 'chase' },
  resist: { phys: 0.8 },
  attacks: [
    // 내려찍기
    { kind: 'slam', cooldown: 4.5, range: [0, 110], windup: 0.65, radius: 100, damage: 15, recover: 0.6 },
    // 살깃
    {
      kind: 'shoot',
      cooldown: 5,
      range: [200, 520],
      windup: 0.6,
      recover: 0.4,
      pattern: { shape: 'aimed', proj: 'eb.quill', count: 5, spread: 0.9, speed: 240, damage: 9, life: 2.4 },
    },
    // 궤 열기 (글로 읽는 공격)
    { kind: 'script', cooldown: 11, warmup: 5, range: [0, 600], windup: 1, recover: 0.8, run: openChest },
  ],
});
