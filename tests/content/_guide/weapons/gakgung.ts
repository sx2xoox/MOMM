import { defineWeapon } from '@/sim/registry';

/**
 * 각궁. 누르고 있으면 시위를 당기고, 떼면 쏜다. 모아 쏘는 연장의 기본형.
 * fire 안에서 ctx.player.weapon.charge 가 당긴 정도다(0.15~1). 단계의 맛은 fire 와 rateAt 에 둔다(모으는 시간을 단계로 바꾸려면 chargeTimeAt).
 */
export default defineWeapon({
  id: 'guide-gakgung',
  name: { ko: '각궁' },
  desc: { ko: '시위를 당겼다 놓는다. 다 당기면 꿰뚫는다.' },
  detail: [{ ko: '다 당기면 피해 30 · 닭 둘을 꿰뚫는다' }, { ko: '당기는 데 0.8초 · 쏜 뒤 0.4초 쉰다' }],
  element: 'phys',
  icon: { motif: 'hwal' },
  held: 'gakgung',
  mode: 'charge',
  // 다 당기는 데 걸리는 시간(초)
  chargeTime: 0.8,
  // 모아 쏘는 연장의 rate 는 쏜 뒤 쉬는 시간을 정한다. 1 / 2.5 = 0.4초 동안은 눌러도 당겨지지 않는다
  rate: 2.5,
  rateAt: (level) => (level >= 3 ? 4 : 2.5),
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '쏜 뒤 덜 쉰다.' } },
    { desc: { ko: '다 당긴 살이 닭 넷을 꿰뚫는다.' } },
    { desc: { ko: '피해가 더 는다.' } },
  ],
  awaken: {
    requires: 'guide-mo',
    name: { ko: '명궁' },
    desc: { ko: '반만 당겨도 꿰뚫는다.' },
  },
  fire(ctx, ev) {
    const lv = ctx.level;
    const c = ctx.player.weapon.charge;
    // 틱마다 더해 차오르니 1 에 조금 못 미칠 수 있다
    const full = c >= 0.98;
    const pierce = full || (ctx.awakened && c >= 0.5) ? (lv >= 4 ? 4 : 2) : 0;
    ctx.volley({
      proj: 'guide-p.sal',
      angle: ev.angle,
      speed: 520 + 480 * c,
      damage: (lv >= 5 ? 12 : lv >= 2 ? 10 : 8) + 22 * c,
      range: 380 + 340 * c,
      pierce,
      knockback: 60 + 140 * c,
    });
  },
});
