import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { lv } from '../cards/_lib';

/** 이만큼 쏘지 않으면 숨이 찬다 */
const HUSH = 1.5;
/** 숨찬 한 발: 쏜 뒤 이만큼 안에 처음 닿는 연장 타격에서 창이 열린다(화살이 날아가 닿을 때까지 기다린다) */
const ARM_WINDOW = 1.5;
/** 처음 닿은 타격에서 이만큼 안의 연장 타격이 한 발로 친다(꿰뚫는 화살 한 대) */
const HIT_WINDOW = 0.15;
const HUSH_MUL = 1.7;
/** 그 한 발이 대장닭에 맞으면 (우두머리는 대장닭으로 치지 않는다) */
const LEADER_MUL = 2.7;
/** 대장닭을 잡으면 재주와 고유 재주의 재사용을 이만큼 돌려받는다 */
const USURP_REFUND = 4;

/** 밤 사냥: 대장닭 · 우두머리를 찾는 거리, 조준선에서 벗어나도 되는 각, 그것이 없을 때 큰 닭을 찾는 거리 */
const HUNT_RANGE = 1000;
const HUNT_ARC = 0.7;
const BIG_RANGE = 700;
const HUNT_DAMAGE = 120;

interface Mem {
  /** 마지막으로 쏜 때 */
  last?: number;
  /** 숨이 찼다 */
  ready?: boolean;
  /** 숨찬 한 발이 날아가는 동안 */
  arm?: number;
  /** 지금 열린 "그 한 발" 창 */
  win?: number;
}

/** 각 차이(−π..π 로 접은 절댓값) */
function turn(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * 밤 사냥이 노릴 닭: 1000 안의 대장닭 · 우두머리 가운데 조준선과 각이 가장 작은 것(0.7 rad 안).
 * 그 각 안에 없으면 그 가운데 가장 가까운 것. 대장닭도 우두머리도 없으면 700 안에서 최대 체력이 가장 큰 닭.
 */
function quarry(ctx: PlayerCtx): Enemy | null {
  const pl = ctx.player;
  let aimed: Enemy | null = null;
  let aimedTurn = HUNT_ARC;
  let near: Enemy | null = null;
  let nearD = HUNT_RANGE;
  for (const e of ctx.world.enemies) {
    if (e.dead || e.spawnT > 0 || !(e.leader || e.boss !== null)) continue;
    const d = Math.hypot(e.x - pl.x, e.y - pl.y);
    if (d > HUNT_RANGE) continue;
    const t = turn(Math.atan2(e.y - pl.y, e.x - pl.x), pl.aim);
    if (t <= aimedTurn) {
      aimed = e;
      aimedTurn = t;
    }
    if (d <= nearD) {
      near = e;
      nearD = d;
    }
  }
  if (aimed !== null) return aimed;
  if (near !== null) return near;
  let big: Enemy | null = null;
  for (const e of ctx.enemiesIn(pl.x, pl.y, BIG_RANGE)) {
    if (e.dead || e.spawnT > 0) continue;
    if (big === null || e.maxHp > big.maxHp) big = e;
  }
  return big;
}

/**
 * 부엉이. 멀리서, 한 발로, 대장닭부터. 서열을 위에서부터 허문다.
 * 숨죽이기: 1.5초 쏘지 않으면 숨이 차고, 다음 한 발이 +70%(대장닭이면 +170%). 대장닭을 잡으면 재사용이 4초씩 준다.
 *  탄은 쏠 때 피해가 굳으니, 숨찬 한 발은 처음 닿는 연장 타격에 0.15초 창을 여는 식으로 셈한다(arsenal §2).
 * 회피는 길고 느린 활공이다. 0.42초 내내 맞지 않고, 그동안 활을 모을 수 있다.
 * 밤 사냥: 겨눈 쪽의 대장닭 하나를 멀리서 꿰뚫는다. 벽도 닭도 가리지 않는다.
 */
export default defineCharacter({
  id: 'bueongi',
  name: { ko: '부엉이' },
  epithet: { ko: '소리 없는 것' },
  blurb: [{ ko: '날개 소리가 없다. 닭은 맞고서야 안다.' }, { ko: '멀리서, 한 발로, 대장닭부터.' }],
  rig: 'bueongi',
  base: { maxHp: 80, moveSpeed: 185, critChance: 0.12 },
  weapon: 'hwal',
  altWeapons: ['hwaseung', 'geomungo', 'saechong'],
  titles: [{ ko: '밤귀 밝은 것' }, { ko: '날갯짓도 숨긴 것' }, { ko: '달도 모르게 온 것' }],
  startSkill: 'yeonnalligi',
  unlock: 'ach.gwibalgeun',
  passive: {
    name: { ko: '숨죽이기' },
    desc: { ko: '쏘지 않고 참으면 다음 한 발이 세다.' },
    detail: [
      { ko: '1.5초 쏘지 않으면 다음 한 발 피해 +70%' },
      { ko: '그 한 발이 대장닭에 맞으면 +170%' },
      { ko: '대장닭을 잡으면 재사용이 4초씩 준다' },
    ],
    hooks: {
      onNodeEnter(ctx) {
        const m = ctx.mem as Mem;
        m.last = ctx.time;
        m.ready = false;
      },
      onTick(ctx) {
        const m = ctx.mem as Mem;
        const now = ctx.time;
        m.last ??= now;
        if (m.ready === true || now - m.last < HUSH) return;
        m.ready = true;
        const pl = ctx.player;
        ctx.fx('spark', pl.x, pl.y - 18, { c: P.moon });
        ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
      },
      onFire(ctx) {
        const m = ctx.mem as Mem;
        m.last = ctx.time;
        if (m.ready === true) {
          m.ready = false;
          m.arm = ctx.time + ARM_WINDOW;
        }
      },
      modifyHit(ctx, spec, target) {
        if (spec.source?.kind !== 'weapon') return;
        const m = ctx.mem as Mem;
        const now = ctx.time;
        if (m.ready === true) {
          // 탄 없이 바로 치는 연장: 쏘는 그 틱의 타격이 숨찬 한 발이다
          m.win = now + HIT_WINDOW;
          m.ready = false;
          m.last = now;
        } else if ((m.arm ?? 0) > now) {
          m.win = now + HIT_WINDOW;
          m.arm = 0;
        }
        if ((m.win ?? 0) > now) spec.damage *= target.leader && target.boss === null ? LEADER_MUL : HUSH_MUL;
      },
      onUsurp(ctx) {
        ctx.refund(USURP_REFUND);
      },
    },
  },
  active: {
    name: { ko: '밤 사냥' },
    desc: { ko: '겨눈 쪽의 대장닭 하나를 멀리서 꿰뚫는다.' },
    detail: [{ ko: '피해 120 · 벽도 닭도 가리지 않는다' }, { ko: '대장닭이 없으면 가장 큰 닭을 고른다' }, { ko: '재사용 13초' }],
    cooldown: 13,
    icon: { motif: 'eye', variant: 2, tint: P.moon },
    cast(ctx) {
      const pl = ctx.player;
      const e = quarry(ctx);
      if (e === null) {
        // 노릴 닭이 없다: 깃털만 날린다 (재사용은 돈다)
        ctx.fx('feathers', pl.x, pl.y, { n: 6 });
        return;
      }
      const a = Math.atan2(e.y - pl.y, e.x - pl.x);
      const d = Math.hypot(e.x - pl.x, e.y - pl.y);
      ctx.fx('beam', pl.x, pl.y, { a, s: d, c: P.white });
      ctx.hit(e, { damage: lv(ctx, HUNT_DAMAGE), element: 'phys', critAdd: 0.25, knockback: 200 });
      ctx.fx('feathers', e.x, e.y, { n: 10 });
      ctx.fx('sfx', e.x, e.y, { str: 'hit_hard' });
    },
  },
  dash: { dist: 230, time: 0.42, iframes: 0.5, cooldown: 2.6, charges: 1 },
});
