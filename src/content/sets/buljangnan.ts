import { defineSet } from '@/sim/registry';

const SPREAD_RANGE = 130;

/** 불장난. 불 기운 패 세 장이면 선다. 족보의 기본형: 조건, 보정, 훅. */
export default defineSet({
  id: 'buljangnan',
  name: { ko: '불장난' },
  desc: { ko: '불타던 닭이 쓰러지면 옆 닭에 옮겨붙는다.' },
  detail: [{ ko: '불 기운 패 3장' }, { ko: '화상: 3초 동안 초당 4' }, { ko: '지속 시간 +20%' }],
  need: { suit: 'fire', count: 3 },
  mods: [{ stat: 'duration', pct: 0.2 }],
  hooks: {
    onKill(ctx, ev) {
      if (ev.statuses.indexOf('burn') < 0) return;
      const next = ctx.nearestEnemy(ev.x, ev.y, SPREAD_RANGE);
      if (next === null) return;
      ctx.applyStatus(next, { id: 'burn', power: 4, duration: 3 });
      ctx.fx('ember', next.x, next.y, { n: 4 });
    },
  },
});
