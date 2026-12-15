import { defineSet } from '@/sim/registry';

/** 천둥 사냥. 찢긴 볏과 천둥북을 다 쥐면 선다. 재주 칸이 하나 는다. */
export default defineSet({
  id: 'follow-cheondungsanyang',
  name: { ko: '천둥 사냥' },
  desc: { ko: '재주를 하나 더 쥘 수 있다.' },
  detail: [{ ko: '찢긴 볏 · 천둥북' }, { ko: '재주 칸 +1' }],
  need: { cards: ['follow-jjitginbyeot', 'follow-cheondungbuk'] },
  mods: [{ stat: 'skillSlots', add: 1 }],
});
