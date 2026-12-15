import { defineLore } from '@/sim/registry';

/** 뒤척임. 줄기 일곱째. 사건 ppuriteum 에서 「들여다본다」를 고르면 열린다. */
export default defineLore({
  id: 'l.35.dwicheogim',
  title: { ko: '뒤척임' },
  lines: [
    { ko: '닭은 빛을 낼 줄 모른다.' },
    { ko: '닭이 울면 뿌리 밑의 무언가가 잠결에 뒤척인다.' },
    { ko: '그때 날개 밑에서 빛이 샌다. 그것이 거짓 새벽이다.' },
    { ko: '많이 울면 아주 깬다. 그러면 날이 밝는다.' },
  ],
  when: { counter: 'lore:l.35.dwicheogim', gte: 1 },
});
