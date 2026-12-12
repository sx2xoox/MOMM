import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 양념 방울 (조율 4차). 반반의 바른 쪽이 솔을 털어 날리는 방울이다(docs/plan/bosses.md 4장 「양념 털기」).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 맞는 둘레는 18: 벽(wall)으로 늘어놓으면 방울 사이
 * (42 간격)로는 못 지나고 비워 둔 칸으로 지난다. 느리고 굵어서 구르기로 뚫으면 무적이 끝날 때 아직 방울 속이다. 닭의 탄이라 더운 색이다: 양념의 붉은 몸에 감빛 속.
 */
export default defineProjectile({
  id: 'eb.glob',
  look: { shape: 'ink', color: P.glaze, core: P.persimmon, trail: 'dots', scale: 1.1 },
  radius: 18,
  motion: { kind: 'linear' },
});
