import { defineSkill } from '@/sim/registry';

const REACH = 420;

/** 석전. 가장 가까운 닭 둘레에 돌을 던져 떨군다. 떨어질 자리를 쏠 때 정하는 재주의 기본형. */
export default defineSkill({
  id: 'guide-seokjeon',
  name: { ko: '석전' },
  desc: { ko: '가까운 닭 둘레에 돌을 던져 떨군다.' },
  detail: [{ ko: '돌 2알 · 한 알에 피해 14' }, { ko: '사거리 420 · 재사용 5초' }],
  element: 'phys',
  icon: { motif: 'biseokchigi' },
  cooldown: 5,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '돌이 3알이 된다.' } },
    { desc: { ko: '더 넓게 친다.' } },
    { desc: { ko: '돌이 5알이 된다.' } },
  ],
  cast(ctx) {
    const t = ctx.nearestEnemy(undefined, undefined, REACH);
    // 재사용은 cast 를 부르기 전에 이미 걸렸다. 닿을 닭이 없으면 4초를 돌려받아 1초 뒤에 다시 본다.
    // refund 에는 이 재주의 id 를 준다. 생략하면 다른 재주와 고유 재주까지 다 돌려받는다
    if (t === null) {
      ctx.refund(4, ctx.source.id);
      return;
    }
    const lv = ctx.level;
    const stones = lv >= 5 ? 5 : lv >= 3 ? 3 : 2;
    const pl = ctx.player;
    for (let i = 0; i < stones; i++) {
      // 첫 알은 닭 위에, 나머지는 둘레에
      const a = ctx.rng.angle();
      const d = i === 0 ? 0 : ctx.rng.range(30, 70);
      const tx = t.x + Math.cos(a) * d;
      const ty = t.y + Math.sin(a) * d;
      ctx.shoot({
        proj: 'guide-p.seokjeon',
        angle: Math.atan2(ty - pl.y, tx - pl.x),
        speed: 0,
        damage: 0,
        tx,
        ty,
        args: [lv >= 2 ? 18 : 14, lv >= 4 ? 1.4 : 1],
      });
    }
  },
});
