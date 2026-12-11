import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 마지막 불씨 자리에서 이만큼 벗어날 때마다 불씨 하나 */
const STEP = 48;
/** 남는 불씨: 0.45초 전조 뒤 1.8초 동안 탄다 */
const EMBER = Object.freeze({ radius: 22, delay: 0.45, duration: 1.8, tick: 0.4, damage: 3, burn: 2, burnFor: 2 });

/**
 * 불붙은. 지나간 자리에 불이 남는다: 마지막 불씨에서 48 을 벗어날 때마다 발자리에 작은 불씨 장판.
 * 불씨 자리에서 벗어난 거리로 잰다. 서서 떠밀리기만 하는 닭은 아무것도 남기지 않고, 느린 닭도 걸은 만큼 남긴다.
 * 쫓기는 동안 뒤를 따라 밟지 않으면 된다.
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
    if (lx !== undefined && ly !== undefined && Math.hypot(e.x - lx, e.y - ly) < STEP) return;
    d.bb_x = e.x;
    d.bb_y = e.y;
    if (lx === undefined) return;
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
