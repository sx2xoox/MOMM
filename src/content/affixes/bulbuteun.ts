import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 이만큼 걸을 때마다 불씨 하나 */
const STEP = 48;
/** 한 틱에 이보다 덜 움직이면 서 있는 것으로 친다(무리 속에서 밀리는 것까지 세지 않게) */
const STILL = 0.25;
/** 남는 불씨: 0.45초 전조 뒤 1.8초 동안 탄다 */
const EMBER = Object.freeze({ radius: 22, delay: 0.45, duration: 1.8, tick: 0.4, damage: 3, burn: 2, burnFor: 2 });

/**
 * 불붙은. 지나간 자리에 불이 남는다: 48 을 걸을 때마다 발자리에 작은 불씨 장판.
 * 서 있는 닭은 아무것도 남기지 않는다. 쫓기는 동안 뒤를 따라 밟지 않으면 된다.
 */
export default defineAffix({
  id: 'bulbuteun',
  name: { ko: '불붙은' },
  desc: { ko: '지나간 자리에 불이 남는다.' },
  aura: { kind: 'flame', color: P.persimmon },
  minDepth: 10,
  onTick(e, ctx) {
    const d = e.data;
    const lx = d.bb_x;
    const ly = d.bb_y;
    d.bb_x = e.x;
    d.bb_y = e.y;
    if (lx === undefined || ly === undefined) return;
    const moved = Math.hypot(e.x - lx, e.y - ly);
    if (moved < STILL) return;
    d.bb_d = (d.bb_d ?? 0) + Math.min(moved, STEP);
    if (d.bb_d < STEP) return;
    d.bb_d -= STEP;
    const f = EMBER;
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: f.radius },
      visual: 'fire',
      element: 'fire',
      delay: f.delay,
      duration: f.duration,
      tick: f.tick,
      damage: f.damage,
      status: [{ id: 'burn', power: f.burn, duration: f.burnFor }],
    });
  },
});
