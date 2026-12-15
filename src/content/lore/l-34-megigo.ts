import { defineLore } from '@/sim/registry';

/** 메기고 받기. 줄기 여섯째. 사건 uljul 에서 「줄을 따라 세어 본다」를 고르면 열린다. */
export default defineLore({
  id: 'l.34.megigo',
  title: { ko: '메기고 받기' },
  lines: [
    { ko: '울음은 동쪽 끝에서 시작한다.' },
    { ko: '첫닭이 메기면 옆 닭이 받고 그 옆 닭이 또 받는다.' },
    { ko: '그렇게 마을 마당까지 온다.' },
    { ko: '마당의 닭은 제가 새벽을 불렀다고 믿는다.' },
  ],
  when: { counter: 'lore:l.34.megigo', gte: 1 },
});
