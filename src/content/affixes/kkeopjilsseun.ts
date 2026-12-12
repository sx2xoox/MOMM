import { defineAffix } from '@/sim/registry';

/** 한 방에 먹히는 피해의 한도 (최대 체력 비율) */
const CAP = 0.12;
/** 껍질 연출 사이(초). 산탄 여러 알이 한 틱에 걸려도 한 번만 */
const FX_GAP = 0.1;

/**
 * 껍질 쓴. 한 번에 크게 다치지 않는다: 한 방은 최대 체력의 12% 까지만 먹힌다.
 * 맞을 때마다 한도만큼은 꼭 깎이니 끝내 쓰러진다. 큰 한 방 연장에게는 벽이고 연사에게는 없는 것과 같다.
 * guard 는 손님 기기에서도 돈다: 복제되는 maxHp 만 읽는다. 한도에 걸린 방에는 껍질이 튄다.
 */
export default defineAffix({
  id: 'kkeopjilsseun',
  name: { ko: '껍질 쓴' },
  desc: { ko: '한 번에 크게 다치지 않는다.' },
  minDepth: 32,
  guard(e, damage) {
    const cap = e.maxHp * CAP;
    return damage < cap ? damage : cap;
  },
  onHurt(e, ctx, damage) {
    if (damage < e.maxHp * CAP * (1 - 1e-9)) return;
    if (ctx.time < (e.data.kp_fx ?? 0)) return;
    e.data.kp_fx = ctx.time + FX_GAP;
    ctx.fx('shell', e.x, e.y - e.radius, { n: 5 });
  },
});
