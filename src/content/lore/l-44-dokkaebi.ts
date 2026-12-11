import { defineLore } from '@/sim/registry';

/** 도깨비의 전적. 관찰. 도깨비로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.44.dokkaebi',
  title: { ko: '도깨비의 전적' },
  lines: [
    { ko: '도깨비는 씨름 전적을 바위에 새긴다.' },
    { ko: '이긴 판만 새긴다.' },
    { ko: '바위는 아직 깨끗하다.' },
  ],
  when: { counter: 'char:dokkaebi', gte: 8 },
});
