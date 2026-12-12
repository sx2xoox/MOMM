import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, WorldView } from '@/sim/types';
import { enemyEvery } from '../_lib/clock';
import { brood, eggBroken, eggHatches, eggStill, hatchClock } from './_egg';

const HATCH = 7.5;

/** 제 무리에 산 맏이알이나 산 암탉이 있는가. 없으면 이 배는 곯는다 */
function sitting(e: Enemy, world: WorldView): boolean {
  for (const o of world.enemies) {
    if (!o.dead && o.flockId === e.flockId && (o.defId === 'majial' || o.defId === 'amtak')) return true;
  }
  return false;
}

/**
 * 품은알 (docs/plan/bosses.md 3장, 곁닭). 알할멈이 한 배로 낳는 알이다. 7.5 + 1.5초 동안 두면 병아리가 나온다.
 * 서열: 0.2초마다 제 무리를 본다. 산 맏이알도 산 암탉도 없으면 곯는다(e.data.egg_rot):
 * 곯은 알은 0.6초마다 잿빛 먼지를 내고, 시간이 차도 아무것도 낳지 않는다. 무리 없이 떨어진 알(알비)은 곯지 않는다.
 * 기절 · 빙결을 받지 않는다(무리가 굳어도 시계는 간다).
 */
export default defineEnemy({
  id: 'pumeunal',
  name: { ko: '품은알' },
  blurb: { ko: '깨지 않고 두면 병아리가 나온다.' },
  lore: [{ ko: '맏이알이 깨지면 곯아서 빈 껍데기만 남는다.' }, { ko: '할멈은 알마다 이름을 붙였다. 다 같은 이름이다.' }],
  tier: 'fodder',
  look: {
    body: 'egg',
    size: 24,
    palette: { body: P.henCream, mark: P.henBrown },
    pattern: 'speckled',
    gait: 0,
  },
  hp: 12,
  speed: 0,
  radius: 12,
  mass: 6,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  immune: ['stun', 'freeze'],
  attacks: [hatchClock(HATCH, 28)],
  onTick(e, ctx) {
    eggStill(e, ctx, HATCH);
    const d = e.data;
    if (d.egg_rot !== 1 && e.flockId >= 0 && enemyEvery(e, ctx, 'pumeunal', 0.2) && !sitting(e, ctx.world)) d.egg_rot = 1;
    if (d.egg_rot === 1 && enemyEvery(e, ctx, 'pumeunal_rot', 0.6)) ctx.fx('dust', e.x, e.y - 6, { s: 0.6, c: P.ashDark });
  },
  onHurt(e) {
    eggBroken(e);
  },
  onDeath(e, ctx) {
    if (eggHatches(e, ctx, P.henCream)) ctx.spawn('byeongari', e.x, e.y, brood(e));
  },
});
