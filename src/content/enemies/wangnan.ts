import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { brood, eggBroken, eggHatches, eggStill, hatchClock } from './pumeunal';

const HATCH = 10.5;

/**
 * 왕란 (docs/plan/bosses.md 3장, 곁닭). 알할멈이 끝까지 아껴 둔 큰 알이다. 10.5 + 1.5초 동안 두면 씨암탉이 나온다
 * (씨암탉은 병아리를 부른다). 체력 150 을 그 안에 깎아야 한다. 무리 없이 놓여 곯지 않는다.
 * 기절 · 빙결을 받지 않는다(시계는 늘 간다).
 */
export default defineEnemy({
  id: 'wangnan',
  name: { ko: '왕란' },
  blurb: { ko: '값을 더 쳐주는 알이다. 나오는 것도 크다.' },
  lore: [{ ko: '씨암탉이 들어 있다. 씨암탉은 병아리를 부른다.' }, { ko: '할멈이 끝까지 아껴 두는 알이다.' }],
  tier: 'heavy',
  look: {
    body: 'egg',
    size: 60,
    palette: { body: P.henCream, mark: P.persimmon },
    pattern: 'laced',
    gait: 0,
  },
  hp: 150,
  speed: 0,
  radius: 30,
  mass: 20,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  immune: ['stun', 'freeze'],
  attacks: [hatchClock(HATCH, 60)],
  onTick(e, ctx) {
    eggStill(e, ctx, HATCH);
  },
  onHurt(e) {
    eggBroken(e);
  },
  onDeath(e, ctx) {
    if (eggHatches(e, ctx, P.henCream)) ctx.spawn('ssiamtak', e.x, e.y, brood(e));
  },
});
