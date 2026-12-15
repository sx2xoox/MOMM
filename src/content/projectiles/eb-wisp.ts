import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 혼불. 느리게 와서 가장 가까운 밤손님 쪽으로 돌아 든다(0.5초 뒤부터, 초당 1.5 rad, 600 안).
 * 쏘는 쪽이 120 안팎으로 쏜다. 소품에 막히니 석순을 사이에 두면 꺼진다. 닭의 탄이라 더운 색이다.
 */
export default defineProjectile({
  id: 'eb.wisp',
  look: { shape: 'wisp', color: P.persimmon, core: P.dawnHot, trail: 'ember', glow: 0.7 },
  radius: 9,
  motion: { kind: 'homing', turn: 1.5, delay: 0.5, range: 600 },
});
