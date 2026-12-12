import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';

/** 화승총. 누르는 동안 심지를 태워 모으고, 떼면 불살이 닭을 꿰뚫는다. 오래 모을수록 세다. */
export default defineWeapon({
  id: 'follow-hwaseung',
  name: { ko: '화승총' },
  desc: { ko: '모았다 쏘는 불살이 닭을 꿰뚫는다.' },
  detail: [{ ko: '피해 10 · 다 모으면 3배' }, { ko: '모으기 1.2초 · 닭 3마리를 꿰뚫는다' }],
  element: 'fire',
  icon: { motif: 'hwaseung', tint: P.wisp },
  held: 'hwaseung',
  rate: 2.5,
  mode: 'charge',
  chargeTime: 1.2,
  levels: [
    { desc: { ko: '피해가 는다.' } },
    { desc: { ko: '한 마리를 더 꿰뚫는다.' } },
    { desc: { ko: '불살이 멎은 자리에 불이 남는다.' } },
    { desc: { ko: '피해가 더 는다.' } },
  ],
  awaken: {
    requires: 'follow-cheondungbuk',
    name: { ko: '천둥 화승' },
    desc: { ko: '다 모아 쏘면 불살 두 대가 나간다.' },
  },
  unlock: 'follow-ach.mokcheong',
  // id 에 '-' 가 있어 소리 이름으로 쓸 수 없다
  sound: 'shot',
  fire(ctx, ev) {
    const lv = ctx.level;
    const charge = ctx.player.weapon.charge;
    const base = lv >= 5 ? 16 : lv >= 2 ? 12 : 10;
    const full = charge >= 1;
    ctx.volley({
      proj: 'follow-p.hwaseung',
      angle: ev.angle,
      speed: 900,
      damage: base * (1 + 2 * charge),
      range: 640,
      pierce: lv >= 3 ? 4 : 3,
      knockback: 60 + 80 * charge,
      count: ctx.awakened && full ? 2 : 1,
      spread: 0.12,
      args: [lv >= 4 ? 1 : 0, 4],
    });
  },
});
