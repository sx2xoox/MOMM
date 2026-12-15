import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 닭발. 갈지자로 몰려온다. 병아리보다 빠르고 겨누기 어렵다. */
export default defineEnemy({
  id: 'dakbal',
  name: { ko: '닭발' },
  blurb: { ko: '몸은 팔렸고 발만 남았다. 그 발이 온다.' },
  lore: [{ ko: '골목에서 가장 싼 안주였다.' }, { ko: '싼 것들은 떼로 다닌다.' }],
  tier: 'fodder',
  look: {
    body: 'feet',
    size: 14,
    palette: { body: P.leg, mark: P.glaze },
    pattern: 'glaze',
    gait: 1,
  },
  hp: 8,
  speed: 112,
  radius: 7,
  mass: 0.3,
  touch: 6,
  xp: 1,
  move: { kind: 'zigzag', period: 0.8, width: 46 },
  noLeader: true,
});
