import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { bossOf } from '../bosses/_kit';
import { brood, eggBroken, eggHatches, eggStill, hatchClock } from './pumeunal';

const HATCH = 5.0;

/**
 * 맏이알 (docs/plan/bosses.md 3장, 곁닭). 한 배의 대장이다(대장 표식이 뜬다). 5 + 1.5초 동안 두면 암탉이 나와
 * 1.6초 뒤 그 배를 거느린다(엔진의 물려받기). 먼저 깨 두면 그 배의 품은알이 통째로 곯는다.
 * 맞아서 깨지면 우두머리의 e.data.eldest 에 그때를 적는다: 알할멈이 다음 무늬 앞에서 한마디 한다.
 * 기절 · 빙결을 받지 않는다(무리가 굳어도 시계는 간다).
 */
export default defineEnemy({
  id: 'majial',
  name: { ko: '맏이알' },
  blurb: { ko: '한 배에서 가장 먼저 깨는 알이다.' },
  lore: [{ ko: '깨면 암탉이 나와 그 배를 거느린다.' }, { ko: '먼저 깨 두면 그 배는 통째로 곯는다.' }],
  tier: 'grunt',
  look: {
    body: 'egg',
    size: 38,
    palette: { body: P.henBrown, mark: P.cinnabar },
    pattern: 'laced',
    gait: 0,
  },
  hp: 40,
  speed: 0,
  radius: 19,
  mass: 8,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  quietDeath: true,
  immune: ['stun', 'freeze'],
  attacks: [hatchClock(HATCH, 40)],
  onTick(e, ctx) {
    eggStill(e, ctx, HATCH);
  },
  onHurt(e, ctx) {
    if (!eggBroken(e)) return;
    const b = bossOf(ctx.world);
    if (b !== null && b.hp > 0) b.data.eldest = ctx.time;
  },
  onDeath(e, ctx) {
    if (eggHatches(e, ctx, P.henBrown)) ctx.spawn('amtak', e.x, e.y, brood(e));
  },
});
