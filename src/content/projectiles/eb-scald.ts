import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 끓는 국물 방울 (조율 4차). 가마솥이 국자로 끼얹는 국물이다(docs/plan/bosses.md 5장 「국물 끼얹기」).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 맞는 둘레는 16: 벽(wall)으로 늘어놓으면 방울 사이
 * (38 간격)로는 못 지나고 비워 둔 칸으로 지난다. 느리고 굵어서 구르기로 뚫으면 무적이 끝날 때 아직 국물 속이다.
 * 닭의 탄이라 더운 색이다: 감빛 국물에 끓는 흰 속.
 */
export default defineProjectile({
  id: 'eb.scald',
  look: { shape: 'bead', color: P.persimmon, core: P.dawnHot, trail: 'dots', glow: 0.3, scale: 1.1 },
  radius: 16,
  motion: { kind: 'linear' },
});
