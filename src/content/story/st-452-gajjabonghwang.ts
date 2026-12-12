import { defineStory } from '@/sim/registry';

/** 가짜 봉황을 처음 쓰러뜨렸을 때. 세 번 재에서 일어난 뒤라 「이번에는」. 제 울음이 해를 띄운다고 믿는 첫닭의 다른 꼴. */
export default defineStory({
  id: 'st.452.gajjabonghwang',
  when: 'boss:gajjabonghwang',
  lines: [
    { ko: '가짜 봉황이 꺼졌다. 이번에는 재에서 일어나지 않았다.' },
    { ko: '제가 닭이라는 것은 그때 처음 알았을 것이다.' },
    { ko: '닭으로는 꽤 훌륭했다. 그 말을 해 준 닭이 없었다.' },
  ],
});
