import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 각궁의 살. 곧게 빨리 날아간다. */
export default defineProjectile({
  id: 'guide-p.sal',
  look: { shape: 'arrow', color: P.celadon, core: P.white, trail: 'line' },
  radius: 5,
});
