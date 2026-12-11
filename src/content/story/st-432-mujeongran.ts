import { defineStory } from '@/sim/registry';

/** 무정란을 처음 쓰러뜨렸을 때. 해의 작은 본. 해가 무정란일지 모른다는 말은 여기서도 하지 않는다. */
export default defineStory({
  id: 'st.432.mujeongran',
  when: 'boss:mujeongran',
  lines: [
    { ko: '무정란이 갈라졌다. 나온 것은 없었다.' },
    { ko: '빈 알을 누가 이만큼 품었는지는 모른다.' },
    { ko: '기다린 만큼 알은 커졌다. 깨는 것과는 다른 일이다.' },
  ],
});
