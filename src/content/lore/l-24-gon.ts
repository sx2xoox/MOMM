import { defineLore } from '@/sim/registry';

/** 곧. 줄기 넷째. 삼경에 처음 들어서면 열린다. */
export default defineLore({
  id: 'l.24.gon',
  title: { ko: '곧' },
  lines: [
    { ko: '알무덤의 알에는 저마다 곧이라고 적혀 있다.' },
    { ko: '품던 닭이 자리를 뜨며 적어 둔 것이다.' },
    { ko: '곧 돌아온다는 뜻인지 곧 깬다는 뜻인지는 적지 않았다.' },
    { ko: '어느 쪽도 아직이다.' },
  ],
  when: { counter: 'max:act', gte: 3 },
});
