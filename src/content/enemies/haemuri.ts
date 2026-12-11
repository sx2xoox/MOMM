import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { HALO_RADIUS } from '../projectiles/eb-halo';

/** 해무리: 등장이 끝나고 0.8초 뒤 처음, 그 뒤 6초마다 불티 넷을 새로 돌린다. 0.5초 앞서 고리가 퍼진다 */
const HALO = Object.freeze({ first: 0.8, every: 6, warn: 0.5, count: 4, damage: 8 });

/**
 * 해무리. 느리게 쫓아오며 둘레에 불티 넷을 돌린다. 닿은 불티는 꺼지고 다음 차례까지 그 자리가 빈다.
 * 멀리서 맴도는 밤손님에게는 느린 불티 여덟을 고리로 퍼뜨린다.
 */
export default defineEnemy({
  id: 'haemuri',
  name: { ko: '해무리' },
  blurb: { ko: '둘레에 불티가 돈다. 비 올 징조는 아니다.' },
  lore: [{ ko: '불티는 닿으면 꺼지고, 조금 있으면 다시 돈다.' }, { ko: '그 틈에 파고드는 밤손님도 있다.' }],
  tier: 'heavy',
  look: {
    body: 'fat',
    size: 46,
    palette: { body: P.henCream, mark: P.ochre },
    comb: 'rose',
    wattle: true,
    tail: 'fan',
    eye: 'closed',
    beak: 'short',
    pattern: 'laced',
    extras: [{ kind: 'halo', color: P.dawn, amount: 0.9 }],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.1,
  },
  hp: 120,
  speed: 48,
  radius: 22,
  mass: 3,
  touch: 12,
  xp: 7,
  move: { kind: 'chase' },
  attacks: [
    {
      kind: 'shoot',
      cooldown: 6.5,
      warmup: 3,
      range: [0, 480],
      windup: 0.7,
      recover: 0.5,
      pattern: { shape: 'ring', proj: 'eb.ember', count: 8, speed: 130, damage: 7 },
    },
  ],
  resist: { fire: 0.5 },
  onTick(e, ctx) {
    const d = e.data;
    const now = ctx.time;
    // onTick 은 등장이 끝난 뒤에야 불린다: 처음 불린 때가 곧 등장이 끝난 때다
    if (d.hm_at === undefined) {
      d.hm_at = now + HALO.first;
      d.hm_warned = 0;
      d.hm_round = 0;
    }
    const at = d.hm_at;
    if (d.hm_warned !== 1 && now >= at - HALO.warn) {
      d.hm_warned = 1;
      ctx.fx('ring', e.x, e.y, { c: P.dawn, s: HALO_RADIUS });
    }
    if (now < at) return;
    // 차례마다 시작 각도를 π/4 씩 어긋나게 한다
    const round = d.hm_round ?? 0;
    const base = (round % 2) * (Math.PI / 4);
    for (let i = 0; i < HALO.count; i++) {
      ctx.shoot(e, { proj: 'eb.halo', angle: 0, speed: 0, damage: HALO.damage, life: HALO.every, args: [base + (i * Math.PI) / 2] });
    }
    d.hm_round = round + 1;
    d.hm_at = now + HALO.every;
    d.hm_warned = 0;
  },
});
