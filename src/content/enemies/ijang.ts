import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/**
 * 확성. 소리가 세 번 커진다 — 좁게, 넓게, 엇갈려서.
 * 둘째 부채(9발)는 첫 부채(7발)의 틈으로 지나가서, 첫 부채를 틈에 서서 피한 자리가 둘째 부채에 맞는다.
 * 셋째는 서로 반대로 휘는 씨앗 부채 둘이 가위처럼 엇갈린다. 곧게 오는 탄이 없으니 탄을 보고 걷는다. 모두 2.4초.
 */
function* loudspeaker(e: Enemy, ctx: EnemyCtx): Script {
  ctx.fx('ring', e.x, e.y, { s: 40, c: P.dawn });
  ctx.pattern(e, { shape: 'aimed', proj: 'eb.pellet', count: 7, spread: 0.9, speed: 190, damage: 7 });
  yield 0.55;
  ctx.fx('ring', e.x, e.y, { s: 60, c: P.dawn });
  ctx.pattern(e, { shape: 'aimed', proj: 'eb.pellet', count: 9, spread: 1.15, speed: 210, damage: 7 });
  yield 0.55;
  ctx.fx('ring', e.x, e.y, { s: 80, c: P.dawn });
  const aim = ctx.aim(e);
  ctx.pattern(e, { shape: 'fan', proj: 'eb.seed', count: 5, spread: 1.3, speed: 200, damage: 7, angle: aim, args: [0.9] });
  ctx.pattern(e, { shape: 'fan', proj: 'eb.seed', count: 5, spread: 1.3, speed: 200, damage: 7, angle: aim + 0.13, args: [-0.9] });
  yield 0.7;
}

/** 이장. 초경의 사냥감. 병아리를 모으고, 떠들고, 운다. 초경에서 배운 것을 한 닭에게서 다 본다. */
export default defineEnemy({
  id: 'ijang',
  name: { ko: '이장' },
  blurb: { ko: '마을 일은 전부 이 닭을 거친다. 새벽도 그렇다.' },
  lore: [{ ko: '아침마다 방송을 한다. 듣는 쪽 사정은 묻지 않는다.' }, { ko: '방송이 끝나면 날이 밝아 있다.' }],
  tier: 'elite',
  look: {
    body: 'rooster',
    size: 56,
    palette: { body: P.henRust, tail: P.henBlack, mark: P.henBlack },
    comb: 'crown',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'long',
    pattern: 'laced',
    extras: [
      { kind: 'sack', amount: 0.7 },
      { kind: 'scarf', color: P.paperAged },
    ],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.4,
  },
  hp: 420,
  speed: 64,
  radius: 24,
  mass: 4,
  touch: 12,
  xp: 40,
  move: { kind: 'keepRange', min: 220, max: 360, strafe: true },
  attacks: [
    // 아침 방송
    { kind: 'crow', cooldown: 14, warmup: 6, range: [0, 620], windup: 0.7, charge: 5, radius: 380, damage: 20, buff: 0.4 },
    // 소집: 병아리는 이장의 무리에 들어, 이장이 쓰러지면 한꺼번에 흩어진다
    { kind: 'summon', enemy: 'byeongari', count: 5, max: 10, cooldown: 10, warmup: 2, windup: 0.6, recover: 0.4 },
    // 확성 (글로 읽는 공격)
    { kind: 'script', cooldown: 6.5, warmup: 1, range: [0, 560], windup: 0.6, weight: 2, run: loudspeaker },
  ],
});
