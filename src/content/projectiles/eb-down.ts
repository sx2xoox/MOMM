import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 솜깃 뭉치 (조율 4차). 흰닭이 곤두세운 깃을 털어 날리는 뭉치다(docs/plan/bosses.md 8장 「깃 세우기」).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 맞는 둘레는 16: 벽(wall)으로 늘어놓으면 뭉치 사이
 * (38 간격)로는 못 지나고 비워 둔 칸으로 지난다. 느리고 굵어서 구르기로 뚫으면 무적이 끝날 때 아직 깃 속이다.
 * 닭의 탄이라 더운 색이다: 흰 깃눈 위에서도 보이게 살깃처럼 감빛 몸에 밝은 속.
 */
export default defineProjectile({
  id: 'eb.down',
  look: { shape: 'feather', color: P.persimmon, core: P.dawnHot, trail: 'line', glow: 0.25, scale: 1.4 },
  radius: 16,
  motion: { kind: 'linear' },
});
