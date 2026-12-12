import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { densest, hasStatus, soon } from './_lib';

const COOLDOWN = 9;
const REACH = 360;
const SECOND_APART = 180;
const HOP_EVERY = 1;

/** 판 하나: 자리 · 반지름(범위 스탯을 곱한 값) · 걷히는 때 · 말이 뛴 수 · 다음에 뛸 때 */
interface Board {
  x: number;
  y: number;
  r: number;
  end: number;
  hops: number;
  hopAt: number;
}

interface Mem {
  boards?: Board[];
}

const HOLD: StatusApply[] = [{ id: 'chill', power: 0.12, duration: 3 }];
const HOP: StatusApply[] = [{ id: 'chill', power: 0.25, duration: 3 }];
const KKON: StatusApply[] = [{ id: 'chill', power: 1, duration: 3 }];

/** c 의 발밑에 판을 그린다 */
function draw(ctx: PlayerCtx, c: Enemy): void {
  const wide = ctx.level >= 4;
  const z = ctx.zone({
    x: c.x,
    y: c.y,
    shape: { kind: 'circle', r: wide ? 130 : 110 },
    visual: 'gonu',
    color: P.ice,
    duration: 5,
    tick: 0.5,
    damage: 2,
    element: 'frost',
    status: HOLD,
    pull: wide ? 150 : 60,
    slow: 0.35,
  });
  const r = z.shape.kind === 'circle' ? z.shape.r : 110;
  ((ctx.mem as Mem).boards ??= []).push({ x: z.x, y: z.y, r, end: ctx.time + z.duration, hops: 0, hopAt: ctx.time + HOP_EVERY });
  ctx.fx('dust', z.x, z.y, { s: r / 40 });
}

/** 판 위의 산 닭들(새 배열) */
function onBoard(ctx: PlayerCtx, b: Board): Enemy[] {
  return ctx.enemiesIn(b.x, b.y, b.r).filter((e) => !e.dead);
}

/** 3단계: 말이 줄을 따라 뛰어 판 위의 닭 하나를 친다. 비기면 세 번째마다 하나를 판에서 뺀다 */
function hop(ctx: PlayerCtx, b: Board): void {
  const on = onBoard(ctx, b);
  if (on.length === 0) return;
  const e = ctx.rng.pick(on);
  ctx.hit(e, { damage: 8, element: 'frost', status: HOP });
  b.hops++;
  ctx.fx('spark', e.x, e.y, { n: 5, c: P.ice });
  ctx.fx('dust', e.x, e.y, { s: 0.5 });
  if (!ctx.awakened || b.hops % 3 !== 0) return;
  // 참고누: 말 셋이 나란히 섰다(꼰). 가장 지친 닭 하나를 판에서 뺀다
  let worst: Enemy | null = null;
  for (const o of onBoard(ctx, b)) {
    if (o.boss !== null) continue;
    if (worst === null || o.hp / o.maxHp < worst.hp / worst.maxHp) worst = o;
  }
  if (worst === null) return;
  const cut = worst.elite ? 0.15 : 0.3;
  if (worst.hp < worst.maxHp * cut) ctx.hit(worst, { damage: worst.hp, raw: true });
  else ctx.hit(worst, { damage: 26, element: 'frost', status: KKON });
  ctx.fx('ring', worst.x, worst.y, { s: 30, c: P.ice });
  ctx.say({ ko: '꼰.' });
}

/** 판이 걷힌다: 길이 막혀 판에 남은 닭이 진다. 2단계부터 꼼짝 못 하던(언 · 기절한) 닭은 깨진다 */
function close(ctx: PlayerCtx, b: Board): void {
  const shatter = ctx.level >= 2;
  for (const e of onBoard(ctx, b)) {
    const stuck = shatter && (hasStatus(e, 'freeze') || hasStatus(e, 'stun'));
    const x = e.x;
    const y = e.y;
    ctx.hit(e, { damage: stuck ? 30 : 12, element: 'frost' });
    if (stuck) ctx.fx('shell', x, y, { c: P.ice });
  }
  ctx.fx('ring', b.x, b.y, { s: b.r, c: P.ice });
}

/**
 * 고누. 닭이 가장 많이 모인 데 발밑에 고누판을 그린다(ZoneVisual 'gonu'). 판은 닭을 가운데로 끌고, 느리게 하고, 서리를 쌓는다.
 * 5초 뒤 판이 걷힐 때 판에 남은 닭이 진다. 판 둘레에서 닭을 붙잡아 두는 것이 밤손님의 몫이다.
 */
export default defineSkill({
  id: 'gonu',
  name: { ko: '고누' },
  desc: { ko: '닭 발밑에 고누판을 그린다. 판이 닭을 붙든다.' },
  detail: [{ ko: '5초 동안 닭을 붙들고 서리를 쌓는다' }, { ko: '걷힐 때 판에 남은 닭에 피해 12' }, { ko: '재사용 9초' }],
  element: 'frost',
  suit: 'frost',
  icon: { motif: 'gonu', variant: 1, tint: P.ice },
  cooldown: COOLDOWN,
  unlock: 'ach.seumugogae',
  levels: [
    { desc: { ko: '판이 걷힐 때 얼어 있는 닭은 깨진다.' } },
    { desc: { ko: '판 위의 말이 줄을 따라 뛰며 닭을 친다.' } },
    { desc: { ko: '나가려는 닭을 판이 다시 끌어들인다.' } },
    { desc: { ko: '판을 둘 그린다.' } },
  ],
  awaken: {
    requires: 'eoreumkkeul',
    name: { ko: '참고누' },
    desc: { ko: '말이 세 번 뛸 때마다 닭 하나를 판에서 뺀다.' },
  },
  cast(ctx) {
    const c = densest(ctx, REACH, 110);
    if (c === null) {
      soon(ctx, 0.5, COOLDOWN);
      return;
    }
    const cx = c.x;
    const cy = c.y;
    draw(ctx, c);
    if (ctx.level < 5) return;
    const far = densest(ctx, REACH, 110, (e) => Math.hypot(e.x - cx, e.y - cy) <= SECOND_APART);
    if (far !== null) draw(ctx, far);
  },
  update(ctx) {
    const boards = (ctx.mem as Mem).boards;
    if (boards === undefined || boards.length === 0) return;
    const now = ctx.time;
    for (const b of boards) {
      if (ctx.level >= 3 && now >= b.hopAt && now < b.end) {
        b.hopAt += HOP_EVERY;
        hop(ctx, b);
      }
      if (now >= b.end) close(ctx, b);
    }
    (ctx.mem as Mem).boards = boards.filter((b) => now < b.end);
  },
});
