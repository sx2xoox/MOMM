import { defineStory } from '@/sim/registry';

/** 첫 새벽. 진 판이 처음 끝날 때 나온다. 위로 한 줄, 깃털이 남는다는 귀띔 한 줄. */
export default defineStory({
  id: 'st.501.dawn1',
  when: 'dawn:1',
  lines: [
    { ko: '날이 밝았다. 밤손님은 굴로 돌아왔다.' },
    { ko: '깃털 몇 닢은 챙겼다. 굴 살림에 보탠다.' },
    { ko: '밤은 또 온다. 그것이 밤의 좋은 점이다.' },
  ],
});
