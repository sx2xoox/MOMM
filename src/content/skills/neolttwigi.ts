import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, clamp, crowing, due, later, soon } from './_lib';

const REACH = 240;
/** 널 저쪽 끝까지의 거리: 닭까지의 거리를 이 사이로 자른다 */
const NEAR = 110;
const FAR = 200;
/** 무적은 지난 무적에서 이만큼 지났을 때만 붙는다(재사용을 당기는 패와 묶여 무적이 이어 붙지 않게) */
const IFRAME_GAP = 2.5;
/** 비기: 담 너머 우는 닭을 보는 거리 */
const SIGHT = 560;

interface NeolMem {
  /** 다음에 무적을 붙일 수 있는 때 */
  ifr?: number;
  /** 거푸 뛴 높이(2단계부터) */
  h?: number;
  /** 지난 내려찍기가 있었는가 · 그 뒤로 맞았는가 */
  prev?: boolean;
  hurt?: boolean;
}

/** 우는 닭마다(없으면 가장 가까운 대장닭 하나) 위에서 벼락을 꽂는다 */
function bolt(ctx: PlayerCtx): void {
  const pl = ctx.player;
  let targets: Enemy[] = ctx.enemiesIn(pl.x, pl.y, SIGHT).filter((e) => !e.dead && crowing(e));
  if (targets.length === 0) {
    const lead = ctx.nearestEnemy(pl.x, pl.y, SIGHT, (e) => e.leader);
    targets = lead !== null ? [lead] : [];
  }
  for (const e of targets) {
    ctx.hit(e, { damage: 28, element: 'shock', status: [{ id: 'stun', power: 1, duration: 0.6 }] });
    ctx.fx('beam', e.x, e.y - 260, { a: Math.PI / 2, s: 260, c: P.violet });
    ctx.fx('spark', e.x, e.y, { n: 6, c: P.violet });
  }
}

/** 널에서 내려와 구른 자리와 널 끝(들)을 친다. ends 는 [x, y, x, y …] */
function land(ctx: PlayerCtx, ends: number[]): void {
  const lv = ctx.level;
  const m = ctx.mem as NeolMem;
  let h = m.h ?? 0;
  if (lv >= 2) {
    // 지난 내려찍기 뒤로 맞지 않았으면 한 칸 더 높다
    if (m.prev === true && m.hurt !== true) h = Math.min(lv >= 5 ? 5 : 3, h + 1);
    m.prev = true;
    m.hurt = false;
  }
  m.h = h;
  const k = 1 + 0.3 * h;
  const pl = ctx.player;
  const r0 = ar(ctx, 60) * k;
  ctx.hitCircle(pl.x, pl.y, r0, { damage: 8 * k, element: 'shock', knockback: 220 });
  ctx.fx('ring', pl.x, pl.y, { s: r0, c: P.violet });
  ctx.fx('dust', pl.x, pl.y, { s: 1.4 });

  const rE = ar(ctx, 56) * k;
  const status: StatusApply[] = [
    { id: 'stun', power: 1, duration: 0.9 + 0.15 * h },
    { id: 'shock', power: 0.3, duration: 3, stacks: 2 },
  ];
  const seen = new Set<number>();
  const tossed: number[] = [];
  for (let i = 0; i < ends.length; i += 2) {
    const ex = ends[i]!;
    const ey = ends[i + 1]!;
    for (const e of ctx.enemiesIn(ex, ey, rE).slice()) {
      if (e.dead || seen.has(e.id)) continue;
      seen.add(e.id);
      ctx.hit(e, { damage: 12 * k, element: 'shock', status });
      if (tossed.length < 5) tossed.push(e.id);
    }
    ctx.fx('ring', ex, ey, { s: rE, c: P.violet });
    ctx.fx('spark', ex, ey, { n: 5, c: P.violet });
  }
  ctx.fx('shake', pl.x, pl.y, { s: 0.35 });
  ctx.fx('sfx', pl.x, pl.y, { str: 'hit_hard' });

  // 3단계: 튀어 오른 닭이 0.8초 뒤 떨어지며 둘레를 친다
  if (lv >= 3 && tossed.length > 0) {
    later(ctx, 0.8, (c) => {
      for (const id of tossed) {
        const e = alive(c, id);
        if (e === null) continue;
        const r = ar(c, 44);
        c.hitCircle(e.x, e.y, r, { damage: 8, element: 'shock' });
        c.fx('dust', e.x, e.y, { s: r / 40 });
      }
    });
  }
  if (ctx.awakened && h >= 2) bolt(ctx);
}

/**
 * 널뛰기. 가까운 닭 쪽으로 널을 깔고 굴러 뛴다. 뛰는 동안은 맞지 않고(2.5초에 한 번),
 * 내려오며 구른 자리를 치고 널 저쪽 끝의 닭을 튀어 올린다(기절 · 감전). 저쪽 끝은 뛸 때 정한다.
 * 밤손님을 띄울 수 없어 뜀은 무적과 먼지 · 고리로만 보인다.
 */
export default defineSkill({
  id: 'neolttwigi',
  name: { ko: '널뛰기' },
  desc: { ko: '널을 굴러 뛴다. 널 저쪽 끝의 닭이 튀어 오른다.' },
  detail: [
    { ko: '구른 자리 피해 8 · 널 끝 피해 12' },
    { ko: '널 끝의 닭은 0.9초 기절한다' },
    { ko: '뛰는 0.4초는 맞지 않는다 · 2.5초에 한 번' },
  ],
  element: 'shock',
  suit: 'shock',
  icon: { motif: 'neolttwigi', tint: P.violet },
  cooldown: 7,
  unlock: 'ach.mokcheong',
  levels: [
    { desc: { ko: '맞지 않고 거푸 뛰면 더 높이 뛴다.' } },
    { desc: { ko: '튀어 오른 닭이 떨어지며 둘레를 친다.' } },
    { desc: { ko: '널 양 끝이 다 튄다. 뒤쪽 닭도 솟는다.' } },
    { desc: { ko: '더 오래 떠 있고 다섯 번까지 높아진다.' } },
  ],
  awaken: {
    requires: 'nalbyeorak',
    name: { ko: '담 너머 구경' },
    desc: { ko: '높이 뛰면 담 너머 우는 닭까지 보여 벼락을 꽂는다.' },
  },
  cast(ctx) {
    const pl = ctx.player;
    const e = ctx.nearestEnemy(pl.x, pl.y, REACH);
    if (e === null) {
      soon(ctx, 0.5);
      return;
    }
    const lv = ctx.level;
    const dx = e.x - pl.x;
    const dy = e.y - pl.y;
    const d = Math.hypot(dx, dy);
    const ux = d > 1e-3 ? dx / d : Math.cos(pl.aim);
    const uy = d > 1e-3 ? dy / d : Math.sin(pl.aim);
    const reach = clamp(d, NEAR, FAR);
    const ends = [pl.x + ux * reach, pl.y + uy * reach];
    // 4단계: 뒤쪽 끝도 솟는다
    if (lv >= 4) ends.push(pl.x - ux * reach, pl.y - uy * reach);
    const m = ctx.mem as NeolMem;
    if (ctx.time >= (m.ifr ?? 0)) {
      ctx.addIframes(lv >= 5 ? 0.6 : 0.4);
      m.ifr = ctx.time + IFRAME_GAP;
    }
    ctx.fx('dust', pl.x, pl.y, { s: 1 });
    ctx.fx('dash', pl.x, pl.y, { a: Math.atan2(uy, ux) });
    later(ctx, lv >= 5 ? 0.5 : 0.35, (c) => land(c, ends));
  },
  update(ctx) {
    due(ctx);
  },
  hooks: {
    onHurt(ctx) {
      const m = ctx.mem as NeolMem;
      m.h = 0;
      m.hurt = true;
    },
  },
});
