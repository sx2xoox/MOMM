import { enemyEvery } from '@/content/_lib/clock';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free, sinceLost } from './_flock';

/** 원수 갚기가 이어지는 시간(기절이 풀린 때부터) */
const RAGE = 6;
/** 원수 갚기 동안의 걸음 배율 (86 → 146) */
const RAGE_SPEED = 1.7;

/**
 * 싸움닭. 쫓아와 날아차기로 내려찍는다.
 * 원수 갚기: 대장을 잃으면 엔진이 주는 기절 0.8초(이 굳는 시간이 전조다)를 받고, 풀리는 순간부터 6초 동안 표적에게 달려든다.
 * 날아차기는 새 대장이 선 뒤부터 평소대로 섞여 나온다(그 전에는 엔진이 공격을 고르지 않는다).
 */
export default defineEnemy({
  id: 'ssaumdak',
  name: { ko: '싸움닭' },
  blurb: { ko: '대장이 쓰러지면 잠깐 굳는다. 그다음이 문제다.' },
  lore: [{ ko: '싸움판에서 구르던 닭이다.' }, { ko: '판돈은 주인이 챙겼고 화는 닭이 챙겼다.' }],
  tier: 'grunt',
  look: {
    body: 'tall',
    size: 40,
    // outline: 가는 tall 몸에 기본 외곽선(ash)을 두르면 실제 크기에서 잿빛 유령처럼 읽힌다. 어두운 재색으로 검은 몸을 살린다
    palette: { body: P.henBlack, wing: P.henRust, outline: P.ashDark },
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
  attacks: [
    // 날아차기: 착지 원이 전조다
    { kind: 'leap', cooldown: 3.6, range: [120, 300], windup: 0.5, airtime: 0.55, radius: 56, damage: 12, maxDist: 280, recover: 0.5 },
  ],
  onTick(e, ctx) {
    if (flockWatch(e, ctx) === 'lost') {
      ctx.fx('ring', e.x, e.y, { s: 40, c: P.vermilion });
      ctx.fx('feathers', e.x, e.y, { n: 3 });
    }
    if (sinceLost(e, ctx) >= RAGE) return;
    if (enemyEvery(e, ctx, 'ssaumdak.ember', 0.35)) ctx.fx('ember', e.x, e.y);
    const t = ctx.target(e);
    // 걷거나 서 있을 때만 걸음을 덮어쓴다(전조 · 날아차기 중에는 엔진에 맡긴다)
    if (t !== null && free(e)) ctx.moveToward(e, t.x, t.y, RAGE_SPEED);
  },
});
