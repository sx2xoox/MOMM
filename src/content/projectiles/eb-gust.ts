import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 회오리. 흰닭이 길을 따라 굴린다(docs/plan/bosses.md 8장 회오리, 14.1). 기준선을 따라 느리게 오며 좌우로 70 씩 흔든다
 * (0.45 번/초, 한 번 흔드는 데 2.2초). 길 너비 300 가운데 140 을 쓰니, 물결이 저쪽으로 간 때에 이쪽 가장자리로 지나친다.
 * 둘 이상 굴릴 때는 쏘는 쪽이 args[0](흔들림의 처음 위상, rad)을 엇갈려 준다. 닭의 탄이라 더운 쪽 크림색이다.
 */
export default defineProjectile({
  id: 'eb.gust',
  look: { shape: 'smoke', color: P.henCream, core: P.paperLit, glow: 0.2, spin: 4, scale: 2.2 },
  radius: 34,
  motion: { kind: 'sine', amp: 70, freq: 0.45 },
});
