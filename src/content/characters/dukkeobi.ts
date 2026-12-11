import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, lv } from '../weapons/_lib';

/** 진 자리: 이 간격마다 발밑에 웅덩이 */
const OOZE_EVERY = 1.2;
const OOZE_R = 44;
const OOZE_TIME = 3.5;
/** 뛰어내린 자리: 둘레 타격과 큰 웅덩이 */
const LAND_R = 110;
const LAND_POOL_R = 90;
const LAND_POOL_TIME = 3;
/** 새끼가 처음 서는 거리와 벌어지는 각 */
const BROOD_GAP = 30;
const BROOD_SPREAD = 0.6;
const BROOD_LIFE = 6;

function venom(ctx: PlayerCtx, stacks: number): StatusApply {
  return { id: 'poison', power: lv(ctx, 0.8), stacks, duration: 4 };
}

/** 독 웅덩이 하나. 0.5초마다 독 한 겹을 올린다 */
function pool(ctx: PlayerCtx, x: number, y: number, r: number, duration: number): void {
  ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r },
    visual: 'poison',
    color: P.venom,
    duration,
    tick: 0.5,
    damage: lv(ctx, 1),
    element: 'poison',
    status: [venom(ctx, 1)],
  });
}

/** 싸울 닭이 하나라도 있는가 (닭 없는 길목을 웅덩이로 덮지 않는다) */
function anyFoe(ctx: PlayerCtx): boolean {
  for (const e of ctx.world.enemies) if (!e.dead && e.spawnT <= 0) return true;
  return false;
}

/** 두꺼비. 느리고 회피는 드물지만 길다. 지나간 자리에 독이 고이고, 새끼를 풀어 닭에게 보낸다. */
export default defineCharacter({
  id: 'dukkeobi',
  name: { ko: '두꺼비' },
  epithet: { ko: '독 품은 것' },
  blurb: [{ ko: '느리다. 지나간 자리가 남는다.' }, { ko: '삼키면 안 되는 것을 닭이 삼킨다.' }],
  rig: 'dukkeobi',
  base: { maxHp: 125, moveSpeed: 165 },
  weapon: 'meokmul',
  altWeapons: ['solip', 'buchae', 'yeouguseul'],
  titles: [{ ko: '헌 집 받은 것' }, { ko: '새 집 지은 것' }, { ko: '복 두꺼비' }],
  startSkill: 'gonggi',
  unlock: 'ach.bamjigi',
  passive: {
    name: { ko: '진 자리' },
    desc: { ko: '지나간 자리에 독이 고인다.' },
    detail: [{ ko: '1.2초마다 발밑에 독 웅덩이가 3.5초' }, { ko: '웅덩이의 닭은 0.5초마다 중독 +1겹' }, { ko: '뛰어내린 자리에는 크게 튄다' }],
    hooks: {
      onTick(ctx) {
        if (!ctx.every('ooze', OOZE_EVERY) || !anyFoe(ctx)) return;
        const pl = ctx.player;
        pool(ctx, pl.x, pl.y, OOZE_R, OOZE_TIME);
      },
      onDashEnd(ctx) {
        const pl = ctx.player;
        const r = ar(ctx, LAND_R);
        ctx.hitCircle(pl.x, pl.y, r, { damage: lv(ctx, 16), element: 'poison', knockback: 260, status: [venom(ctx, 3)] });
        pool(ctx, pl.x, pl.y, LAND_POOL_R, LAND_POOL_TIME);
        ctx.fx('ring', pl.x, pl.y, { s: r, c: P.venom });
        ctx.fx('shake', pl.x, pl.y, { s: 0.2 });
        ctx.fx('sfx', pl.x, pl.y, { str: 'buk_dung' });
      },
    },
  },
  active: {
    name: { ko: '새끼 풀기' },
    desc: { ko: '새끼 두꺼비 셋이 닭에게 뛰어가 독으로 터진다.' },
    detail: [{ ko: '새끼는 닭에게 뛰어가 터진다' }, { ko: '둘레 70에 피해 14와 중독 5겹' }, { ko: '재사용 12초' }],
    cooldown: 12,
    icon: { motif: 'toad', variant: 2, tint: P.venom },
    cast(ctx) {
      // 뛰어가 터지는 일은 새끼의 두뇌가 한다(allies/dukkeobi_saekki)
      const pl = ctx.player;
      for (let i = -1; i <= 1; i++) {
        const a = pl.aim + BROOD_SPREAD * i;
        ctx.summon('dukkeobi_saekki', pl.x + Math.cos(a) * BROOD_GAP, pl.y + Math.sin(a) * BROOD_GAP, BROOD_LIFE);
      }
      ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
    },
  },
  dash: { dist: 260, time: 0.46, iframes: 0.52, cooldown: 3.4, charges: 1 },
});
