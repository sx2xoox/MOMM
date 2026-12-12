import { defineEvent } from '@/sim/registry';

/**
 * 삿갓 쓴 허수아비 (story.md §3.2-18). 지난밤에 쓰러진 밤손님의 삿갓이다.
 * 판이 되풀이된다는 것을 농으로 한 번 건드린다. 삿갓 패(satgat)를 id 로 집어 준다.
 */
export default defineEvent({
  id: 'heosuabi',
  title: { ko: '삿갓 쓴 허수아비' },
  body: [
    { ko: '밭 가운데 허수아비가 삿갓을 쓰고 서 있다.' },
    { ko: '눈에 익은 삿갓이다. 어젯밤에 쓰고 나간 것이다.' },
    { ko: '어젯밤 일은 잘 기억나지 않는다.' },
  ],
  icon: { motif: 'silhouette', variant: 0 },
  acts: [1],
  weight: 1,
  choices: [
    {
      label: { ko: '삿갓을 도로 쓴다' },
      hint: { ko: '삿갓 패를 얻는다.' },
      outcome: [{ type: 'card', id: 'satgat' }],
      after: { ko: '머리에 꼭 맞는다. 어젯밤의 임자도 이 머리였다.' },
    },
    {
      label: { ko: '씌워 두고 간다' },
      hint: { ko: '깃털을 받는다.' },
      outcome: [{ type: 'feathers', add: 8 }],
      after: { ko: '허수아비 소매에서 깃털이 떨어졌다. 삿갓 삯인 모양이다.' },
    },
    {
      label: { ko: '짚 속을 뒤진다' },
      hint: { ko: '패가 나오거나 닭이 든다.' },
      outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'card', rank: 'tti' }], lose: [{ type: 'fight' }] }],
      after: { ko: '짚을 한 줌 뽑았다. 허수아비가 기울었다.' },
    },
  ],
});
