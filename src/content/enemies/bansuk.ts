import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 닫힌 껍데기가 들여보내는 몫 */
const SHELL = 0.25;
/** 껍데기에 막힐 때 나는 파편: 이 간격(초)에 한 번까지 */
const SHELL_FX_GAP = 0.3;

/** 껍데기가 열려 있는가: 머리를 내민 동안(전조와 쏘기) */
const open = (e: Enemy): boolean => e.anim === 'windup' || e.anim === 'attack';

/**
 * 내밀고 쏘기. 파편 고리 둘(두 번째는 첫 고리의 틈으로 간다)을 0.5초 사이로 쏘고, 1초 더 머리를 내놓고 있는다.
 * 껍데기가 열린 틈은 전조 0.6 + 0.5 + 1.0 = 2.1초다.
 */
function* peek(e: Enemy, ctx: EnemyCtx): Script {
  ctx.pattern(e, { shape: 'ring', proj: 'eb.shard', count: 10, speed: 170, damage: 8, repeat: 2, interval: 0.5, rotate: 0.314 });
  yield 1.5;
}

/**
 * 반숙. 기어 오는 포대. 껍데기가 닫혀 있으면 피해를 4분의 1만 받는다.
 * 쏠 때만 머리를 내밀고, 그동안은 다 받는다. 화상 · 중독은 껍데기를 지난다(막기는 직접 맞은 피해에만 돈다).
 * e.data: bs_fx 다음에 껍데기 파편을 낼 수 있는 때.
 */
export default defineEnemy({
  id: 'bansuk',
  name: { ko: '반숙' },
  blurb: { ko: '덜 깼다. 쏠 때만 고개를 내민다.' },
  lore: [{ ko: '껍데기 안이 편하다고 한다.' }, { ko: '나올 때는 쏠 때뿐이다. 그때 쏘면 된다.' }],
  tier: 'heavy',
  look: {
    body: 'egg',
    size: 40,
    palette: { body: P.henWhite },
    comb: 'single',
    tail: 'none',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'crack', amount: 0.7 }],
    gait: 0.1,
  },
  hp: 80,
  speed: 30,
  radius: 18,
  mass: 3,
  touch: 8,
  xp: 7,
  move: { kind: 'chase' },
  noLeader: true,
  attacks: [{ kind: 'script', cooldown: 4.4, warmup: 2, range: [0, 480], windup: 0.6, run: peek }],
  guard(e, damage) {
    return open(e) ? damage : damage * SHELL;
  },
  onHurt(e, ctx) {
    if (open(e) || ctx.time < (e.data.bs_fx ?? 0)) return;
    e.data.bs_fx = ctx.time + SHELL_FX_GAP;
    ctx.fx('shell', e.x, e.y, { n: 3, s: 0.8, c: P.henWhite });
  },
});
