import { defineWeapon } from '@/sim/registry';

/**
 * 3단계: 낫이 끝에서 머무는 시간(초). 설계서는 0.35초지만 그 값은 다시 베는 틈 0.25초에 맞춘 것이다.
 * 낫은 0.14초마다 다시 베므로(p.sickle) 0.35초를 머물면 두세 번을 더 벤다. 0.25초라야 "한 번 더"이고 §8 의 36.1 에 닿는다.
 */
const HOLD = 0.25;

/**
 * 낫. 던지면 330쯤 나갔다가 돌아온다. 오가며 닭을 모두 지나가고, 같은 닭을 0.14초마다 다시 벤다(p.sickle).
 * 끝에서 느려진 낫에 걸친 닭은 두세 번 베인다. 낫이 서는 자리에 닭을 놓는 것이 이 연장의 겨눔이다.
 * 나갔다 오는 데 1.25초쯤이라 손에 돌아오면 바로 다음 낫이 나간다.
 * 2단계 돌아오는 낫이 아프다 · 3단계 끝에서 머문다 · 4단계 돌아오며 끌고 온다 · 5단계 크다.
 * 각성(저승 명부): 돌아오는 낫이 다 죽어 가는 닭을 거둔다. 거둘 때마다 그 낫이 세진다.
 * 혼자 있는 닭에게(끝에 걸쳤을 때) 1초에 22.0 → 27.3 → 36.1 → 42.6 → 49.2.
 */
export default defineWeapon({
  id: 'nat',
  name: { ko: '낫' },
  desc: { ko: '던지면 돌아온다. 오가며 벤다.' },
  detail: [{ ko: '스칠 때마다 피해 11 · 닭을 지나간다' }, { ko: '330까지 나갔다 돌아온다' }, { ko: '1.25초에 한 번' }],
  element: 'wind',
  icon: { motif: 'nat' },
  held: 'nat',
  rate: 0.8,
  levels: [
    { desc: { ko: '돌아오는 낫이 더 아프게 벤다.' } },
    { desc: { ko: '낫이 끝에서 잠깐 머물며 돈다.' } },
    { desc: { ko: '돌아오는 낫에 걸린 닭이 끌려온다.' } },
    { desc: { ko: '낫이 훨씬 커진다.' } },
  ],
  awaken: {
    requires: 'jeoseungmyeongbu',
    name: { ko: '저승 낫' },
    desc: { ko: '돌아오는 낫이 다 죽어 가는 닭을 거둔다.' },
  },
  unlock: 'ach.natjil',
  fire(ctx, ev) {
    const lv = ctx.level;
    ctx.volley({
      proj: 'p.sickle',
      angle: ev.angle,
      speed: 900,
      damage: lv >= 5 ? 15 : lv >= 4 ? 13 : 11,
      element: 'wind',
      knockback: 40,
      size: lv >= 5 ? 1.5 : 1,
      args: [lv >= 3 ? HOLD : 0, lv, ctx.awakened ? 1 : 0, 0],
    });
  },
});
