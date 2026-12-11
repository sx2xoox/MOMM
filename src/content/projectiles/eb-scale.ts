import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 비늘. 계룡의 비늘 비(docs/plan/bosses.md 10장, 14.1). 똬리 마디가 하나씩 쏜다.
 * 돌면서 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽(마디)이 정한다. 닭의 탄이라 녹슨 붉은 비늘에 감빛 심이다.
 */
export default defineProjectile({
  id: 'eb.scale',
  look: { shape: 'shard', color: P.henRust, core: P.persimmon, spin: 8 },
  radius: 10,
  motion: { kind: 'linear' },
});
