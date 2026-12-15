import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { LText, PlayerCtx, StatMod } from '@/sim/types';

/** 솜씨 한 갈래: 오를 때와 내릴 때의 보정, 그리고 그때 하는 말 */
interface Knack {
  up: StatMod;
  down: StatMod;
  rise: LText;
  fall: LText;
}

const KNACKS: readonly Knack[] = [
  { up: { stat: 'damage', pct: 0.3 }, down: { stat: 'damage', pct: -0.15 }, rise: { ko: '주먹이 맵고' }, fall: { ko: '주먹이 무르다.' } },
  { up: { stat: 'fireRate', pct: 0.3 }, down: { stat: 'fireRate', pct: -0.15 }, rise: { ko: '손이 빠르고' }, fall: { ko: '손이 굼뜨다.' } },
  { up: { stat: 'moveSpeed', pct: 0.2 }, down: { stat: 'moveSpeed', pct: -0.1 }, rise: { ko: '발이 가볍고' }, fall: { ko: '발이 무겁다.' } },
  { up: { stat: 'skillHaste', add: 0.4 }, down: { stat: 'skillHaste', add: -0.2 }, rise: { ko: '재주가 잘 돌고' }, fall: { ko: '재주가 더디다.' } },
  { up: { stat: 'area', pct: 0.3 }, down: { stat: 'area', pct: -0.15 }, rise: { ko: '품이 넓고' }, fall: { ko: '품이 좁다.' } },
  { up: { stat: 'critChance', add: 0.2 }, down: { stat: 'critChance', add: -0.05 }, rise: { ko: '눈이 밝고' }, fall: { ko: '눈이 침침하다.' } },
];

/** 오를 것 1개(2장: 2개)와 내릴 것 1개를 겹치지 않게 뽑아 걸고, 뽑은 것을 한 줄로 말한다 */
function draw(ctx: PlayerCtx): void {
  const order = ctx.rng.shuffle(KNACKS.map((_, i) => i));
  const ups = order.slice(0, Math.min(2, ctx.level));
  const down = order[ups.length]!;
  const mods: StatMod[] = ups.map((i) => KNACKS[i]!.up);
  mods.push(KNACKS[down]!.down);
  ctx.setMods('yeot', mods);
  const words = ups.map((i) => KNACKS[i]!.rise.ko);
  words.push(KNACKS[down]!.fall.ko);
  ctx.say({ ko: words.join(' ') });
}

/**
 * 엿장수 맘대로 (cards.md §12). 손해 패: 길목에 들어설 때마다 여섯 갈래(피해 · 쏘는 속도 · 걸음 · 재주 · 범위 · 치명타)에서
 * 하나가 크게 오르고(2장: 둘) 하나가 내린다. 다음 길목에 들어설 때까지 간다(setMods).
 * 길목 훅은 싸움이 설 때만 오니 장 · 쉼터에서는 뽑지 않는다. 대신 싸움 한가운데서 얻거나 겹쳐도 그 자리에서 뽑아,
 * 얻은 길목부터 듣는다.
 */
export default defineCard({
  id: 'yeotjangsu',
  name: { ko: '엿장수 맘대로' },
  desc: { ko: '길목마다 솜씨 하나가 크게 오르고 하나가 내린다.' },
  detail: [{ ko: '피해·쏘는 속도·걸음·재주·범위·치명타' }, { ko: '오르면 +30%, 내리면 -15%쯤이다' }, { ko: '2장: 둘이 오른다' }],
  suit: 'luck',
  rank: 'kkut',
  icon: { motif: 'taffy', variant: 1, tint: P.gardenia },
  unlock: 'ach.chamgyeon',
  hooks: {
    onAcquire(ctx) {
      draw(ctx);
    },
    onNodeEnter(ctx) {
      draw(ctx);
    },
  },
});
