import { defineStory } from '@/sim/registry';

/** 처음 지킨 밤. 이긴 판이 처음 끝날 때 나온다. 물음의 절반에 답하고 새 물음을 준다. 어미의 첫 기척. */
export default defineStory({
  id: 'st.601.win1',
  when: 'win:1',
  lines: [
    { ko: '밤을 지켰다. 새벽에 울 첫닭이 없다.' },
    { ko: '그런데 동쪽이 붉어진다. 제시간에.' },
    { ko: '닭이 울지 않아도 새벽은 온다.' },
    { ko: '그러면 자정의 거짓 새벽은 누가 밝혔는가.' },
    { ko: '나무뿌리 밑에서 무언가 돌아눕는 소리가 났다.' },
  ],
});
