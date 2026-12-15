import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { ar, densest, due, hasStatus, later, lead, soon } from './_lib';

const COOLDOWN = 7;
const REACH = 380;
const AIR = 0.7;
const SCATTER = 20;
const GAP = 0.15;
const BIG_AT = 0.6;
/** 낙화놀이: 큰 것이 떨어진 뒤 0.4초마다 열 번(4초) */
const RAIN_EVERY = 0.4;
const RAIN_DROPS = 10;
const RAIN_REACH = 300;
const RAIN_BURN: StatusApply[] = [{ id: 'burn', power: 2.5, duration: 2 }];

interface Mem {
  rainLeft?: number;
  rainAt?: number;
}

/** 한 발 쏘아 올린다. 작은 것은 아무 닭이나, 큰 것은 닭이 가장 많이 모인 데를 노린다. 노릴 닭이 없으면 그 발은 쏘지 않는다 */
function launch(ctx: PlayerCtx, big: boolean): void {
  const e = big ? densest(ctx, REACH, 90) : ctx.randomEnemy(REACH);
  if (e === null) return;
  const at = lead(e, AIR);
  const tx = big ? at.x : at.x + ctx.rng.range(-SCATTER, SCATTER);
  const ty = big ? at.y : at.y + ctx.rng.range(-SCATTER, SCATTER);
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.bulkkot',
    x: pl.x,
    y: pl.y,
    angle: Math.atan2(ty - pl.y, tx - pl.x),
    speed: 0,
    damage: 0,
    tx,
    ty,
    size: big ? 1.6 : 1,
    args: [big ? 1 : 0],
  });
  ctx.fx('spark', pl.x, pl.y, { n: 3, c: P.wisp, a: -Math.PI / 2 });
}

/** 낙화놀이 불티 한 점. 이미 불타던 닭 위에 떨어지면 톡 터진다 */
function drop(ctx: PlayerCtx): void {
  const e = ctx.randomEnemy(RAIN_REACH);
  if (e === null) return;
  const x = e.x;
  const y = e.y;
  const was = hasStatus(e, 'burn');
  ctx.hit(e, { damage: 3, element: 'fire', status: RAIN_BURN });
  // 위에서 흘러내리는 불티
  ctx.fx('snow', x, y, { n: 5, s: 0.3, c: P.wisp });
  if (!was) return;
  const r = ar(ctx, 40);
  ctx.hitCircle(x, y, r, { damage: 3, element: 'fire' });
  ctx.fx('ember', x, y, { n: 5, c: P.wisp });
}

/**
 * 불꽃놀이. 폭죽을 쏘아 올려 아무 닭 위에서 터뜨린다(p.bulkkot). 어디서 터질지는 폭죽 마음이다.
 * 3단계부터는 앞 발이 붙인 불 위에 다음 발이 떨어지면 한 번 더 터진다. 4단계에 끝으로 큰 것 하나가 뭉친 데를 친다.
 * 비기(낙화놀이)는 큰 것이 떨어진 뒤 4초 동안 둘레에 불티를 뿌린다.
 */
export default defineSkill({
  id: 'bulkkonnori',
  name: { ko: '불꽃놀이' },
  desc: { ko: '폭죽 세 발을 쏘아 올린다. 닭 위에서 터진다.' },
  detail: [{ ko: '한 발에 둘레 60, 피해 7' }, { ko: '화상 초당 2, 3초' }, { ko: '아무 닭이나 고른다 · 재사용 7초' }],
  element: 'fire',
  suit: 'fire',
  icon: { motif: 'bulkkot', variant: 1, tint: P.wisp },
  cooldown: COOLDOWN,
  levels: [
    { desc: { ko: '터진 자리에 불이 남는다.' } },
    { desc: { ko: '불타는 닭 위에서 터지면 한 번 더 터진다.' } },
    { desc: { ko: '네 발을 쏘고 끝에 큰 것 하나를 더 쏜다.' } },
    { desc: { ko: '큰 것이 터지며 불꽃 여섯으로 갈라진다.' } },
  ],
  awaken: {
    requires: 'hwayak',
    name: { ko: '낙화놀이' },
    desc: { ko: '터진 뒤 4초 동안 불티가 비처럼 내린다.' },
  },
  cast(ctx) {
    if (ctx.randomEnemy(REACH) === null) {
      soon(ctx, 0.5, COOLDOWN);
      return;
    }
    const lv = ctx.level;
    const small = lv >= 4 ? 4 : 3;
    launch(ctx, false);
    for (let i = 1; i < small; i++) later(ctx, GAP * i, (c) => launch(c, false));
    if (lv >= 4) later(ctx, BIG_AT, (c) => launch(c, true));
    if (ctx.awakened) {
      // 마지막 발(큰 것)이 떨어지는 때부터 불티가 내린다
      later(ctx, BIG_AT + AIR, (c) => {
        const m = c.mem as Mem;
        m.rainLeft = RAIN_DROPS;
        m.rainAt = c.time;
      });
    }
  },
  update(ctx) {
    due(ctx);
    const m = ctx.mem as Mem;
    while (m.rainLeft !== undefined && m.rainLeft > 0 && m.rainAt !== undefined && ctx.time >= m.rainAt) {
      m.rainLeft--;
      m.rainAt += RAIN_EVERY;
      drop(ctx);
    }
  },
});
