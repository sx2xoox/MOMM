import { defineSet } from '@/sim/registry';

/** 윷판. 복 기운 패 3장이면 선다(같은 패를 겹친 것도 센다). 족보의 기본형: 조건, 보정, 훅. */
export default defineSet({
  id: 'guide-yutpan',
  name: { ko: '윷판' },
  desc: { ko: '치명타가 날 때마다 엽전 1닢을 얻는다.' },
  detail: [{ ko: '복 기운 패 3장' }, { ko: '치명타 확률 +5%' }],
  need: { suit: 'luck', count: 3 },
  mods: [{ stat: 'critChance', add: 0.05 }],
  hooks: {
    onCrit(ctx) {
      ctx.addCoins(1);
    },
  },
});
