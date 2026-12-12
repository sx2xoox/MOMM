import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 노른자 방울 (조율 4차). 무정란의 열린 칸으로 넘친 속이다(docs/plan/bosses.md 7장 「속 넘침」).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 맞는 둘레는 16: 줄로 늘어놓으면 방울 사이
 * (38 간격)로는 못 지나고 비워 둔 칸으로 지난다. 느리고 굵어서 구르기로 뚫으면 무적이 끝날 때 아직 방울 속이다.
 * 닭의 탄이라 더운 색이다: 감빛 몸에 새벽빛 속.
 */
export default defineProjectile({
  id: 'eb.yolk',
  look: { shape: 'orb', color: P.persimmon, core: P.dawn, trail: 'dots', glow: 0.2, scale: 1.1 },
  radius: 16,
  motion: { kind: 'linear' },
});
