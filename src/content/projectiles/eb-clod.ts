import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 흙덩이 (조율 4차). 새벽잡이가 마당 흙을 차 올려 날리는 덩이다(docs/plan/bosses.md 2장 「흙 차기」).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 맞는 둘레는 16: 벽(wall)으로 늘어놓으면 덩이 사이
 * (38 간격)로는 못 지나고 비워 둔 칸으로 지난다. 느리고 굵어서 구르기로 뚫으면 무적이 끝날 때 아직 흙 속이다.
 * 닭의 탄이라 더운 색이다: 녹슨 흙빛 몸에 감빛 속.
 */
export default defineProjectile({
  id: 'eb.clod',
  look: { shape: 'orb', color: P.henRust, core: P.persimmon, trail: 'dots', scale: 1.1 },
  radius: 16,
  motion: { kind: 'linear' },
});
