import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { enemyEvery } from '@/content/_lib/clock';
import { flockWatch, free, sinceLost } from '@/content/enemies/_flock';

const RAGE = 6;

/**
 * 싸움닭 (docs/plan/enemies.md). 대장을 잃으면 엔진이 주는 기절 0.8초 뒤에 6초 동안 표적에게 달려든다(원수 갚기).
 * 서열을 읽는 닭의 본보기: flockWatch 가 'lost' 를 내는 틱(기절이 풀리는 틱)에 알고, sinceLost 로 6초를 센다.
 */
export default defineEnemy({
  id: 'verify-ssaumdak',
  name: { ko: '싸움닭' },
  blurb: { ko: '대장이 쓰러지면 잠깐 굳는다. 그다음이 문제다.' },
  lore: [{ ko: '싸움판에서 구르던 닭이다.' }, { ko: '판돈은 주인이 챙겼고 화는 닭이 챙겼다.' }],
  tier: 'grunt',
  look: {
    body: 'tall',
    size: 40,
    palette: { body: P.henBlack, wing: P.henRust },
    comb: 'spike',
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'patchy',
    extras: [
      { kind: 'spurs', amount: 0.9 },
      { kind: 'bandana', color: P.vermilion },
    ],
    gait: 0.8,
  },
  hp: 38,
  speed: 86,
  radius: 14,
  mass: 1.2,
  touch: 10,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [{ kind: 'leap', cooldown: 3.6, range: [120, 300], windup: 0.5, airtime: 0.55, radius: 56, damage: 12, maxDist: 280, recover: 0.5 }],
  onTick(e, ctx) {
    if (flockWatch(e, ctx) === 'lost') {
      ctx.fx('ring', e.x, e.y, { s: 40, c: P.vermilion });
      ctx.fx('feathers', e.x, e.y, { n: 3 });
    }
    if (sinceLost(e, ctx) >= RAGE) return;
    if (enemyEvery(e, ctx, 'ember', 0.35)) ctx.fx('ember', e.x, e.y);
    const t = ctx.target(e);
    // 걷거나 서 있을 때만 걸음을 덮어쓴다(전조 · 공격 중에는 엔진에 맡긴다)
    if (t !== null && free(e)) ctx.moveToward(e, t.x, t.y, 1.7);
  },
});
