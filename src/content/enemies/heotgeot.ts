import { P } from '@/render/palette';
import type { ChickenLook } from '@/render/look';
import { defineEnemy } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { Element, Enemy, EnemyCtx, LText, WorldView } from '@/sim/types';
import { bossOf } from '../bosses/_kit';
import { flockWatch, sinceLost } from './_flock';

/**
 * 헛것 — 달걀귀신이 세워 두는 똑같은 귀신 (docs/plan/bosses.md 6장 「곁닭 — 헛것」, 14.3).
 * 이름 · 한 줄 · 생김새 · 기운 저항을 우두머리와 같게 둔다. 마우스를 올려도, 그림을 봐도 가려낼 수 없어야 한다.
 * 다른 것은 셋뿐이다: 얼굴의 금(우두머리의 덧그림에만 있다), 진짜에게 걸어 둔 상태 이상의 표시, 쏘면 터지는 것.
 *
 * 숨바꼭질은 우두머리가 b.data 의 dg_ 칸으로 이끈다(DG · MODE). 헛것과 우두머리는 같은 걸음 함수(seekStep)를 돌린다:
 * 같은 자리 셈 · 같은 속력 · 같은 동작 · 같은 차례 쏘기. 그래서 눈으로 좇지 않으면 가려지지 않는다.
 * 동작을 제 손으로 쥐려고, 나오자마자 끝나는 script 공격 하나를 하고 그 뒤로는 굳는 시간(recover)에 머문다.
 * 엔진은 그동안 바라보는 쪽만 표적으로 돌리고 걸음 · 동작을 건드리지 않는다(onTick 이 쥔다).
 */

/** 우두머리와 헛것이 함께 쓰는 생김새 (tools/gallery/sections/boss-art-a.ts 의 BOSS_LOOKS 와 같다) */
export const GWISIN_LOOK: ChickenLook = {
  body: 'ghost',
  size: 132,
  palette: { body: P.henWhite, wing: P.paper, tail: P.ash, mark: P.inkSoft },
  comb: 'none',
  tail: 'long',
  eye: 'none',
  beak: 'none',
  pattern: 'solid',
  // 오골의 먹빛 그림자와 가르려고, 알 껍데기 빛으로 희미하게 번진다
  aura: { kind: 'glow', color: P.bone },
  gait: 0.2,
};

/** 우두머리와 헛것의 같은 이름 · 한 줄 · 기운 저항 · 몸 */
export const GWISIN_NAME: LText = { ko: '달걀귀신' };
export const GWISIN_BLURB: LText = { ko: '알에서 나오다 말아 얼굴이 생기지 않았다.' };
export const GWISIN_RESIST: Partial<Record<Element, number>> = { shadow: 0.5, moon: 1.3 };
export const GWISIN_RADIUS = 40;
export const GWISIN_TOUCH = 12;

/** 우두머리 b.data 의 숨바꼭질 칸 */
export const DG = {
  /** MODE 가운데 하나 */
  mode: 'dg_mode',
  /** 고리 가운데 · 반지름 · 자리 수 · 첫 자리 각 */
  cx: 'dg_cx',
  cy: 'dg_cy',
  r: 'dg_r',
  n: 'dg_n',
  a0: 'dg_a0',
  /** 고리가 도는 빠르기(rad/초)와 돌기 시작한 때. 찾기 전에는 t0 가 아주 먼 뒤다 */
  w: 'dg_w',
  t0: 'dg_t0',
  /** 1 이면 고리 반지름이 4초 주기로 ±40 숨 쉰다 */
  breathe: 'dg_br',
  /** 모이기가 끝나는 때 */
  ge: 'dg_ge',
  /** 맞바꿈 한 번의 시작과 길이 */
  ss: 'dg_ss',
  sd: 'dg_sd',
  /** 차례 쏘기의 시작 · 간격 · 1 이면 마주 보는 둘이 함께 */
  ts: 'dg_ts',
  iv: 'dg_iv',
  pair: 'dg_pair',
  /** 숨바꼭질 판 번호 */
  sid: 'dg_sid',
  /** 통곡을 시작한 때 */
  wt: 'dg_wt',
  /** 식은 때와 식으며 움찔하는 길이 */
  ct: 'dg_ct',
  ch: 'dg_ch',
} as const;

export const MODE = { COLD: 0, GATHER: 1, SHUFFLE: 2, RISE: 3, SEARCH: 4, WAIL: 5 } as const;

/** 자리 번호 · 맞바꿈의 처음 자리 · 끝 자리 · 굽는 쪽(+1 안쪽 길, −1 바깥쪽 길) · 통곡 차례. 우두머리 b.data 에 닭 id 로 적는다 */
export const slotKey = (id: number): string => `dg_slot:${id}`;
export const fromKey = (id: number): string => `dg_from:${id}`;
export const toKey = (id: number): string => `dg_to:${id}`;
export const bendKey = (id: number): string => `dg_bend:${id}`;
export const wailKey = (id: number): string => `dg_wk:${id}`;

/** 차례 쏘기 · 솟기 · 통곡 */
export const TURN = Object.freeze({ windup: 0.6, show: 0.3, rest: 1.4, count: 3, spread: 0.36, speed: 220, damage: 8 });
export const RISE_T = 0.6;
export const WAIL = Object.freeze({ windup: 0.9, gap: 0.25, count: 6, speed: 150, damage: 7 });
/** 맞바꿈의 굽은 길: 가운데가 현에서 이만큼 비켜난다 */
export const BEND = 70;
/** 원한: 헛것이 터지며 뱉는 혼불 */
export const GRUDGE = Object.freeze({ count: 2, speed: 150, damage: 8, life: 4, spread: 0.6 });
/** 맏헛것을 잃은 것을 안 뒤(기절 0.8초가 풀린 때) 새 맏이가 설 때까지 쏘지 않는다 */
const HUSH = 1.6;
/** 숨바꼭질 밖에서 고리가 서 있는 동안의 t0 */
export const NEVER = 1e9;

/** 싸움터의 달걀귀신(우두머리). 없거나 쓰러지는 중이 아니면 그 몸, 아니면 null */
export function gwisinOf(world: WorldView): Enemy | null {
  const b = bossOf(world);
  if (b !== null && b.defId === 'dalgyalgwisin') return b;
  for (const e of world.enemies) if (!e.dead && e.boss !== null && e.defId === 'dalgyalgwisin') return e;
  return null;
}

/** 자리 slot 의 t 때 점 (고리는 찾기 동안만 돌고 숨 쉰다) */
export function slotPos(d: Record<string, number>, slot: number, t: number): { x: number; y: number } {
  const n = Math.max(1, d[DG.n] ?? 1);
  const run = Math.max(0, t - (d[DG.t0] ?? NEVER));
  const a = (d[DG.a0] ?? 0) + (slot * Math.PI * 2) / n + (d[DG.w] ?? 0) * run;
  const r = (d[DG.r] ?? 300) + (d[DG.breathe] === 1 ? 40 * Math.sin((run * Math.PI * 2) / 4) : 0);
  return { x: (d[DG.cx] ?? 0) + Math.cos(a) * r, y: (d[DG.cy] ?? 0) + Math.sin(a) * r };
}

/**
 * 맞바꿈 동안 id 가 지날 점. 처음 자리에서 끝 자리로, 고리 안쪽(bend +1) 또는 바깥쪽(−1)으로 가운데가 BEND 만큼 굽은 길.
 * 맞바꿈에 끼지 않은 닭은 처음 자리 = 끝 자리라 제자리다.
 */
export function swapPos(d: Record<string, number>, id: number, t: number): { x: number; y: number } {
  const from = d[fromKey(id)] ?? d[slotKey(id)] ?? 0;
  const to = d[toKey(id)] ?? from;
  const p0 = slotPos(d, from, t);
  if (to === from) return p0;
  const p2 = slotPos(d, to, t);
  const u0 = (t - (d[DG.ss] ?? t)) / Math.max(0.1, d[DG.sd] ?? 1);
  const u = u0 <= 0 ? 0 : u0 >= 1 ? 1 : u0;
  const k = u * u * (3 - 2 * u);
  const mx = (p0.x + p2.x) / 2;
  const my = (p0.y + p2.y) / 2;
  let nx = (d[DG.cx] ?? 0) - mx;
  let ny = (d[DG.cy] ?? 0) - my;
  let nl = Math.hypot(nx, ny);
  if (nl < 1) {
    // 마주 보는 두 자리: 현이 가운데를 지난다. 현에 수직인 쪽을 안쪽으로 친다
    nx = -(p2.y - p0.y);
    ny = p2.x - p0.x;
    nl = Math.hypot(nx, ny) || 1;
  }
  const bend = d[bendKey(id)] ?? 1;
  // 2차 베지어의 가운데는 조절점까지의 절반이다
  const qx = mx + (nx / nl) * bend * BEND * 2;
  const qy = my + (ny / nl) * bend * BEND * 2;
  const a = (1 - k) * (1 - k);
  const b = 2 * (1 - k) * k;
  const c = k * k;
  return { x: a * p0.x + b * qx + c * p2.x, y: a * p0.y + b * qy + c * p2.y };
}

/** 차례 쏘기의 지금: cyc 몇 바퀴째(−1 이면 아직), r 제 차례 전조가 시작된 뒤 흐른 초(음수면 아직 아니다) */
export function turnOf(d: Record<string, number>, slot: number, t: number): { cyc: number; r: number } {
  const ts = d[DG.ts] ?? NEVER;
  const rel = t - ts;
  if (rel < 0) return { cyc: -1, r: -1 };
  const n = Math.max(1, d[DG.n] ?? 1);
  const pair = d[DG.pair] === 1;
  const turns = pair ? Math.ceil(n / 2) : n;
  const iv = d[DG.iv] ?? 0.5;
  const cycle = (turns - 1) * iv + TURN.windup + TURN.rest;
  const cyc = Math.floor(rel / cycle);
  const k = pair ? slot % turns : slot;
  return { cyc, r: rel - cyc * cycle - k * iv };
}

/** 그 점으로 world 단위 속력 v 로 간다(이 틱에 닿을 만큼만). 움직였으면 true */
function go(ctx: EnemyCtx, e: Enemy, x: number, y: number, cap: number, burrow: boolean): boolean {
  const dist = Math.hypot(x - e.x, y - e.y);
  if (dist < 2) {
    ctx.stop(e);
    return false;
  }
  const v = Math.min(cap, dist / DT);
  ctx.moveToward(e, x, y, v / Math.max(1, e.def.speed));
  if (burrow && e.anim !== 'burrow') ctx.setAnim(e, 'burrow');
  return v * DT > 0.5;
}

/**
 * 숨바꼭질 한 틱. 우두머리와 헛것이 똑같이 돌린다. 진짜인지는 쏘기 · 걷기 · 동작 어디에도 드러나지 않는다.
 * slot 은 지금 제 자리 번호, quiet 면 제 차례에 쏘지 않는다(맏헛것을 잃고 굳은 헛것). 우두머리의 무적은 우두머리가 맡는다.
 */
export function seekStep(ctx: EnemyCtx, e: Enemy, d: Record<string, number>, slot: number, quiet: boolean): void {
  const t = ctx.time;
  const mode = d[DG.mode] ?? MODE.COLD;
  const sid = d[DG.sid] ?? 0;
  const me = e.data;
  if (mode === MODE.GATHER) {
    const p = slotPos(d, slot, t);
    const left = Math.max(0.15, (d[DG.ge] ?? t) - t);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    if (dist >= 6) go(ctx, e, p.x, p.y, Math.min(1400, Math.max(300, dist / left)), true);
    else {
      ctx.stop(e);
      if (e.anim !== 'burrow') ctx.setAnim(e, 'burrow');
    }
    return;
  }
  if (mode === MODE.SHUFFLE) {
    const p = swapPos(d, e.id, t);
    go(ctx, e, p.x, p.y, 2400, true);
    if (e.anim !== 'burrow') ctx.setAnim(e, 'burrow');
    return;
  }
  if (mode === MODE.RISE) {
    const p = slotPos(d, slot, t);
    go(ctx, e, p.x, p.y, 2400, false);
    if (me.dg_rose !== sid) {
      me.dg_rose = sid;
      ctx.setAnim(e, 'spawn');
    }
    return;
  }
  if (mode === MODE.SEARCH) {
    const p = slotPos(d, slot, t);
    const far = Math.hypot(p.x - e.x, p.y - e.y);
    go(ctx, e, p.x, p.y, 360, false);
    // 걷는 그림은 자리가 흐르는 빠르기로 정한다: 틱마다 따라잡았는지로 정하면 천천히 흐르는 자리에서 걷기와 서기가
    // 한 틱씩 번갈아 몸이 떤다
    const q = slotPos(d, slot, t + 0.2);
    const moving = far > 10 || Math.hypot(q.x - p.x, q.y - p.y) > 2.4;
    const turn = turnOf(d, slot, t);
    const fired = me.dg_fs === sid && (me.dg_fc ?? -1) >= turn.cyc;
    let pose: 'walk' | 'idle' | 'windup' | 'attack' = moving ? 'walk' : 'idle';
    if (turn.cyc >= 0 && turn.r >= 0 && !quiet) {
      if (turn.r < TURN.windup && !fired) pose = 'windup';
      else if (!fired) {
        me.dg_fs = sid;
        me.dg_fc = turn.cyc;
        ctx.pattern(e, { shape: 'aimed', proj: 'eb.shard', count: TURN.count, spread: TURN.spread, speed: TURN.speed, damage: TURN.damage });
        pose = 'attack';
      } else if (turn.r < TURN.windup + TURN.show) pose = 'attack';
    }
    if (e.anim !== pose) ctx.setAnim(e, pose);
    return;
  }
  if (mode === MODE.WAIL) {
    ctx.stop(e);
    const wt = d[DG.wt] ?? t;
    const at = wt + WAIL.windup + WAIL.gap * ((d[wailKey(e.id)] ?? 0) + 1);
    let pose: 'windup' | 'attack' | 'idle' = 'windup';
    if (me.dg_wf === wt) pose = t < (me.dg_wa ?? 0) ? 'attack' : 'idle';
    else if (t >= at) {
      me.dg_wf = wt;
      me.dg_wa = t + TURN.show;
      ctx.pattern(e, { shape: 'ring', proj: 'eb.shard', count: WAIL.count, speed: WAIL.speed, damage: WAIL.damage });
      pose = 'attack';
    }
    if (e.anim !== pose) ctx.setAnim(e, pose);
    return;
  }
  // 식었다: 그 자리에 선다. 식는 순간 움찔한다
  ctx.stop(e);
  const since = t - (d[DG.ct] ?? -1e9);
  const pose = since < (d[DG.ch] ?? 0) ? 'hurt' : 'idle';
  if (e.anim !== pose) ctx.setAnim(e, pose);
}

/** 숨바꼭질이 돌고 있는가(식지 않았다) */
export function warm(d: Record<string, number>): boolean {
  return (d[DG.mode] ?? MODE.COLD) !== MODE.COLD;
}

export default defineEnemy({
  id: 'heotgeot',
  name: GWISIN_NAME,
  blurb: GWISIN_BLURB,
  lore: [{ ko: '이것은 헛것이다. 얼굴에 금이 없다.' }, { ko: '쏘면 터지고, 터지면서 원한을 뱉는다.' }],
  tier: 'grunt',
  look: GWISIN_LOOK,
  hp: 46,
  speed: 300,
  radius: GWISIN_RADIUS,
  mass: 4,
  touch: GWISIN_TOUCH,
  xp: 0,
  move: { kind: 'static' },
  resist: GWISIN_RESIST,
  // 나오자마자 한 번 하고 끝나는 공격. 그 뒤로는 굳는 시간에 머물러 onTick 이 걸음과 동작을 쥔다.
  // 기다림 없이(warmup 0) 바로 잡아야 모이기(1.4초)가 끝나기 전에 새 헛것도 흙무덤이 된다
  attacks: [
    {
      kind: 'script',
      warmup: 0,
      windup: 0.35,
      cooldown: 0.5,
      recover: 1e6,
      *run(e) {
        e.data.dg_ready = 1;
      },
    },
  ],
  quietDeath: true,
  // 흙무덤으로 섞이거나 솟는 동안은 진짜도 무적이다. 헛것만 닳으면 가려지므로 똑같이 막는다(동작으로 정해 손님 기기도 같다)
  guard: (e, damage) => (e.anim === 'burrow' || e.anim === 'spawn' ? 0 : damage),
  onTick(e, ctx) {
    // 헛 공격의 굳는 틈부터 걸음과 동작을 쥔다. 그래야 갓 솟은 헛것이 힘 모으는 꼴(가짜 전조)로 서 있지 않는다.
    // 그 전에는 엔진이 매 틱 서 있는 꼴로 되돌리므로 손대지 않는다
    if (e.data.dg_ready !== 1 && e.anim !== 'windup' && e.anim !== 'burrow') return;
    const b = gwisinOf(ctx.world);
    const news = flockWatch(e, ctx);
    if (b === null || b.hp <= 0) {
      ctx.stop(e);
      if (e.anim !== 'idle') ctx.setAnim(e, 'idle');
      return;
    }
    const d = b.data;
    const slot = d[slotKey(e.id)];
    if (slot === undefined && (d[DG.mode] ?? MODE.COLD) !== MODE.WAIL) {
      // 이번 판에 자리가 없다(이번 판이 시작된 뒤에 섰다): 식은 채 서 있는다
      ctx.stop(e);
      if (e.anim !== 'idle') ctx.setAnim(e, 'idle');
      return;
    }
    const hushed = news === 'lost' || sinceLost(e, ctx) < HUSH;
    seekStep(ctx, e, d, slot ?? 0, hushed);
  },
  onDeath(e, ctx) {
    const b = gwisinOf(ctx.world);
    ctx.fx('ink', e.x, e.y - 30, { s: 1.4, n: 8, c: P.inkSoft });
    ctx.fx('spawnPoof', e.x, e.y, { s: 2.6 });
    if (b === null || b.hp <= 0) return;
    // 식은 헛것과 맏헛것은 조용히 꺼진다
    if (!warm(b.data) || e.leader) return;
    const a = ctx.aim(e);
    for (let k = 0; k < GRUDGE.count; k++) {
      const off = (k - (GRUDGE.count - 1) / 2) * GRUDGE.spread * 2;
      ctx.shoot(e, { proj: 'eb.wisp', angle: a + off, speed: GRUDGE.speed, damage: GRUDGE.damage, life: GRUDGE.life });
    }
    ctx.fx('sfx', e.x, e.y, { str: 'hit_soft' });
  },
});
