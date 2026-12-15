import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script, WorldView } from '@/sim/types';
import { bossOf } from '../bosses/_kit';
import { leaderOf } from './_flock';

/**
 * 문하생 — 오골의 곁닭 (docs/plan/bosses.md 9장 「서열 — 문하생」). 단계 1 에 셋이 들어와 싸움터 가장자리에 앉는다.
 *  싸우는 것은 대장(맏제자) 하나다. 나머지는 제 자리에 앉아서 본다. 대장이 쓰러지면 엔진이 다음 서열을 세운다
 *  (체력 ×1.5 · 수식어 하나). 앉은 제자를 건드리면 차례를 잊고 일어나 덤빈다(세지지는 않는다).
 *  엔진은 무리에 하나만 남으면 물려받기를 하지 않는다. 그때 남은 하나는 대장 없이도 일어난다(마지막 차례다).
 *  베기: 엔진의 전조(windup 0.55) 동안 표적 쪽으로 전조 선(len 260 · width 30)을 깔고, 그 선을 따라 620 으로 260 을 간다.
 *  앉은 제자도 엔진이 공격을 고르지만, 동작은 onTick 이 앉음 · 걸음으로 덮고 run 은 그냥 끝난다.
 * 걸음은 엔진의 keepRange(120–200)다: 싸우는 제자는 베기 거리(90–240) 안에 머문다. 곧장 쫓으면 몸이 닿는 데까지 붙어
 * 베기 거리 안쪽 끝(90)보다 가까워져 다시는 베지 못한다. 앉은 제자는 onTick 이 그 걸음을 제 자리로 돌려 덮는다.
 * 자리 · 동작이 곧 신호다(data 는 손님에게 가지 않는다): 앉아 있으면 idle, 일어나 쫓으면 walk.
 */

/** 문하생의 e.data 칸 */
export const MH = Object.freeze({
  /** 1 = 맞아서 차례를 잊었다(싸운다) */
  hit: 'mh_hit',
  /** 제 자리 */
  sx: 'mh_sx',
  sy: 'mh_sy',
  /** 1 = 이번 전조에 선을 깔았다(run 이 벤다) */
  go: 'mh_go',
  /** 깐 선의 각 */
  a: 'mh_a',
});

/** 베기 */
export const CUT = Object.freeze({ len: 260, width: 30, windup: 0.55, speed: 620, hitR: 18, damage: 12 });
/** 앉는 자리: 벽에서 이만큼 안쪽 */
export const SEAT_INSET = 120;
/** 들어오는 문: 벽에서 이만큼 안쪽(여기서 나와 제 자리로 걸어 들어온다) */
export const DOOR_INSET = 36;
/** 제 자리에 이만큼 들면 앉는다 */
const SEATED = 6;

/**
 * 서열 rank 의 자리. 싸움터 가운데에서 −π/2 + rank × 2π/3 쪽으로 나가 벽에서 inset 안쪽의 네모에 닿는 점.
 * 서열 0 은 위 가운데, 1 은 오른쪽 아래, 2 는 왼쪽 아래다.
 */
export function seatAt(world: WorldView, rank: number, inset = SEAT_INSET): { x: number; y: number } {
  const a = -Math.PI / 2 + (rank % 3) * ((Math.PI * 2) / 3);
  const hw = Math.max(10, world.arena.w / 2 - inset);
  const hh = Math.max(10, world.arena.h / 2 - inset);
  const cx = Math.cos(a);
  const cy = Math.sin(a);
  const t = Math.min(Math.abs(cx) > 1e-9 ? hw / Math.abs(cx) : Infinity, Math.abs(cy) > 1e-9 ? hh / Math.abs(cy) : Infinity);
  return { x: cx * t, y: cy * t };
}

/**
 * 지금 싸우는가: 대장이다 · 맞았다 · 오골이 없다 · 무리에 대장이 없고 나 하나만 남았다.
 */
export function fighting(e: Enemy, world: WorldView): boolean {
  if (e.leader || e.data[MH.hit] === 1) return true;
  const b = bossOf(world);
  if (b === null || b.hp <= 0 || e.flockId < 0) return true;
  if (leaderOf(e, world) !== null) return false;
  let alive = 0;
  for (const o of world.enemies) if (!o.dead && o.flockId === e.flockId) alive++;
  return alive <= 1;
}

function* cut(e: Enemy, ctx: EnemyCtx): Script {
  const d = e.data;
  if (d[MH.go] !== 1) return;
  d[MH.go] = 0;
  const a = d[MH.a] ?? ctx.aim(e);
  const x0 = e.x;
  const y0 = e.y;
  const ex = x0 + Math.cos(a) * CUT.len;
  const ey = y0 + Math.sin(a) * CUT.len;
  const mul = CUT.speed / Math.max(1, e.def.speed);
  ctx.setAnim(e, 'attack');
  ctx.fx('dust', x0, y0, { a, s: 0.6 });
  const most = CUT.len / CUT.speed + 0.15;
  const step = CUT.speed * ctx.dt;
  for (let t = 0; t < most; t += ctx.dt) {
    if (Math.hypot(e.x - x0, e.y - y0) >= CUT.len - 6) break;
    ctx.moveToward(e, ex, ey, mul);
    // 이번 틱에 닿을 자리를 벤다. 몸통 박치기는 움직인 뒤에 보므로, 지금 자리를 베면 칼보다 몸이 먼저 닿는다
    ctx.hurtPlayersIn(e, e.x + Math.cos(a) * step, e.y + Math.sin(a) * step, CUT.hitR, CUT.damage);
    yield 0;
  }
  ctx.stop(e);
  ctx.fx('slash', e.x, e.y, { a, s: 30, c: P.cinnabar });
}

export default defineEnemy({
  id: 'munhasaeng',
  name: { ko: '문하생' },
  blurb: { ko: '차례가 올 때까지 앉아서 본다.' },
  lore: [{ ko: '맏제자가 쓰러져야 다음 제자가 일어난다.' }, { ko: '앉은 제자는 건드리면 차례를 잊는다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 34,
    palette: { body: P.henBlack, comb: P.cinnabar },
    comb: 'rose',
    tail: 'sickle',
    eye: 'glow',
    beak: 'hook',
    pattern: 'solid',
    extras: [
      { kind: 'wingBlade', color: P.ash },
      { kind: 'bandana', color: P.white },
    ],
    aura: { kind: 'shadow', color: P.inkSoft },
    gait: 0.8,
  },
  hp: 60,
  speed: 110,
  radius: 14,
  mass: 1,
  touch: 8,
  xp: 0,
  move: { kind: 'keepRange', min: 120, max: 200 },
  attacks: [{ kind: 'script', cooldown: 2.6, range: [90, 240], windup: CUT.windup, recover: 0.5, run: cut }],
  onTick(e, ctx) {
    const d = e.data;
    if (fighting(e, ctx.world)) {
      // 엔진이 전조를 막 시작했다: 표적 쪽으로 선을 깔고 그 각을 적어 둔다(run 이 그 선을 따라 벤다)
      if (e.anim === 'windup' && d[MH.go] !== 1) {
        const a = ctx.aim(e);
        d[MH.a] = a;
        d[MH.go] = 1;
        ctx.zone(e, {
          x: e.x,
          y: e.y,
          angle: a,
          shape: { kind: 'line', len: CUT.len, width: CUT.width },
          visual: 'telegraph',
          delay: CUT.windup,
          duration: 0,
          damage: 0,
        });
      }
      return;
    }
    // 앉아서 본다: 제 자리로 걸어가 앉는다(엔진의 걸음과 전조 동작을 덮는다)
    d[MH.go] = 0;
    if (d[MH.sx] === undefined || d[MH.sy] === undefined) {
      const s = seatAt(ctx.world, e.rank);
      d[MH.sx] = s.x;
      d[MH.sy] = s.y;
    }
    const sx = d[MH.sx];
    const sy = d[MH.sy];
    if (Math.hypot(sx - e.x, sy - e.y) > SEATED) {
      ctx.moveToward(e, sx, sy, 1);
      ctx.setAnim(e, 'walk');
    } else {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
    }
  },
  onHurt(e) {
    e.data[MH.hit] = 1;
  },
});
