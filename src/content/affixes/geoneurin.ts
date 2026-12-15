import { P } from '@/render/palette';
import { Enemies, defineAffix } from '@/sim/registry';
import type { Enemy, EnemyCtx, SpawnOpts } from '@/sim/types';

/** 경마다 불러 모으는 떼 닭 */
const SWARM: Readonly<Record<string, string>> = {
  chogyeong: 'byeongari',
  igyeong: 'dakbal',
  samgyeong: 'naldalgyal',
  sagyeong: 'hakdong',
  ogyeong: 'bulti',
};
/** 그 밖의 경(또는 그 경의 떼 닭이 아직 없을 때) */
const FALLBACK = 'byeongari';
/** 붙는 순간 넷, 그 뒤 14초마다 둘, 모두 열까지 */
const CALL = Object.freeze({ first: 4, more: 2, max: 10, every: 14, warn: 0.6, near: 40, far: 70 });
/** 고리를 낸 뒤 이보다 오래 굳어 있었으면 고리를 다시 낸다(전조가 늘 부르기 바로 앞에 오게) */
const STALE = 0.2;

/** 둘레 40–70 에 고르게 흩어 부른다. 대장의 무리에 든다. 부른 수를 gn_n 에 쌓는다 */
function call(e: Enemy, ctx: EnemyCtx, n: number): void {
  if (n <= 0 || ctx.world.combat.cleared) return;
  const want = SWARM[ctx.world.arena.biomeId];
  const id = want !== undefined && Enemies.has(want) ? want : FALLBACK;
  const opts: SpawnOpts | undefined = e.flockId >= 0 ? { flockId: e.flockId } : undefined;
  const base = ctx.rng.angle();
  for (let i = 0; i < n; i++) {
    const a = base + (i * Math.PI * 2) / n + ctx.rng.range(-0.3, 0.3);
    const r = ctx.rng.range(CALL.near, CALL.far);
    if (ctx.spawn(id, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, opts) !== null) e.data.gn_n = (e.data.gn_n ?? 0) + 1;
  }
}

/**
 * 거느린. 졸개를 불러 모은다: 붙는 순간(등장이든 승계든) 그 경의 떼 닭 넷을 둘레에 부르고,
 * 14초마다 둘 더(부르기 0.6초 전에 새벽빛 고리). 이 닭이 부른 것이 모두 열이 되면 그친다.
 * 물려받은 대장에게 붙으면 새 대장이 서자마자 졸개가 다시 찬다.
 */
export default defineAffix({
  id: 'geoneurin',
  name: { ko: '거느린' },
  desc: { ko: '졸개를 불러 모은다.' },
  aura: { kind: 'glow', color: P.dawn },
  minDepth: 14,
  onSpawn(e, ctx) {
    e.data.gn_n = 0;
    e.data.gn_r = -1;
    e.data.gn_t = ctx.time + CALL.every;
    call(e, ctx, CALL.first);
  },
  onTick(e, ctx) {
    const d = e.data;
    if ((d.gn_n ?? 0) >= CALL.max || ctx.world.combat.cleared) return;
    const now = ctx.time;
    const ring = d.gn_r ?? -1;
    if (ring < 0) {
      if (now < (d.gn_t ?? now + CALL.every) - CALL.warn) return;
      // 전조: 부르기 0.6초 전
      d.gn_r = now + CALL.warn;
      ctx.fx('ring', e.x, e.y, { s: 50, c: P.dawn });
      return;
    }
    if (now < ring) return;
    if (now - ring > STALE) {
      d.gn_r = now + CALL.warn;
      ctx.fx('ring', e.x, e.y, { s: 50, c: P.dawn });
      return;
    }
    d.gn_r = -1;
    d.gn_t = now + CALL.every;
    call(e, ctx, Math.min(CALL.more, CALL.max - (d.gn_n ?? 0)));
  },
});
