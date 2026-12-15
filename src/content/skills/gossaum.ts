import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import { densest, due, lead, soon } from './_lib';

const COOLDOWN = 9;
const REACH = 340;
const SPEED = 420;
/** 고가 떠나는 거리(가운데에서). 비기(줄패장)는 더 멀리서 와서 무리째 쓸어 온다 */
const FAR = 200;
const FAR_CHIEF = 320;
const CHIEF_REACH = 380;

/**
 * 고싸움. 고 둘이 밤손님이 보기에 왼쪽과 오른쪽에서 달려와 닭이 뭉친 데(가운데 C)에서 맞부딪친다.
 * 지나가는 고가 닭을 가운데로 쓸어 오고, 맞부딪친 자리가 터진다(p.go 의 onExpire). 흩어진 닭을 한 덩이로 만드는 것이 값이다.
 * 고는 raw 로 쏜다: 사거리 스탯에 길이가 늘지 않아 꼭 가운데서 만난다.
 */
export default defineSkill({
  id: 'gossaum',
  name: { ko: '고싸움' },
  desc: { ko: '고 둘이 양쪽에서 달려와 닭을 끼고 부딪친다.' },
  detail: [{ ko: '고가 닭을 가운데로 쓸어 온다' }, { ko: '부딪친 자리 둘레 80에 피해 15' }, { ko: '화상 초당 3, 3초 · 재사용 9초' }],
  element: 'fire',
  suit: 'fire',
  icon: { motif: 'gossaum', tint: P.wisp },
  cooldown: COOLDOWN,
  unlock: 'ach.sagyeong',
  levels: [
    { desc: { ko: '맞부딪친 고가 솟았다가 내리찍는다.' } },
    { desc: { ko: '불똥이 튄다. 불붙은 닭은 더 크게 다친다.' } },
    { desc: { ko: '이긴 고가 그대로 밀고 나간다.' } },
    { desc: { ko: '고 둘이 더 온다. 네 쪽에서 부딪친다.' } },
  ],
  awaken: {
    requires: 'bonghwa',
    name: { ko: '줄패장' },
    desc: { ko: '대장닭을 가운데 둔다. 무리째 쓸려 온다.' },
  },
  cast(ctx) {
    const pl = ctx.player;
    const chief = ctx.awakened ? ctx.nearestEnemy(pl.x, pl.y, CHIEF_REACH, (e) => e.leader && e.boss === null) : null;
    const c = chief ?? densest(ctx, REACH, 80);
    if (c === null) {
      soon(ctx, 0.5, COOLDOWN);
      return;
    }
    const far = chief !== null ? FAR_CHIEF : FAR;
    // 줄패장의 고는 멀리서 와(0.76초) 그동안 대장닭이 걸어간다: 대장닭이 그때 있을 자리에서 부딪친다
    const at = chief !== null ? lead(chief, far / SPEED) : c;
    const cx = at.x;
    const cy = at.y;
    // 축: 밤손님 → 가운데에 수직. 고는 밤손님이 보기에 왼쪽과 오른쪽에서 온다
    const toC = Math.hypot(cx - pl.x, cy - pl.y) > 1 ? Math.atan2(cy - pl.y, cx - pl.x) : pl.aim;
    const from = [toC + Math.PI / 2, toC - Math.PI / 2];
    // 5단계: 밤손님과 가운데를 잇는 방향으로 둘 더 (가운데 너머에서 하나, 밤손님 쪽에서 하나)
    if (ctx.level >= 5) from.push(toC, toC + Math.PI);
    for (let i = 0; i < from.length; i++) {
      const a = from[i];
      ctx.shoot({
        proj: 'p.go',
        x: cx + Math.cos(a) * far,
        y: cy + Math.sin(a) * far,
        angle: a + Math.PI,
        speed: SPEED,
        damage: 0,
        life: far / SPEED,
        pierce: 99,
        knockback: 900,
        size: chief !== null ? 1.6 : 1,
        raw: true,
        args: [i === 0 ? 1 : 0, cx, cy, chief !== null ? chief.id : -1],
      });
    }
    ctx.fx('ring', cx, cy, { s: 40, c: P.wisp });
  },
  update(ctx) {
    due(ctx);
  },
});
