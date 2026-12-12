import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free } from './_flock';

/** 대장 앞으로 나서는 거리 · 막아서러 가는 걸음 배율 · 다 왔다고 칠 거리 · 대장이 없을 때 직접 오는 걸음 배율 · 밀쳐낸 뒤 숨 돌리는 시간 */
const AHEAD = 70;
const STEP = 1.3;
const THERE = 12;
const ALONE = 1.25;
const REST = 0.5;

/**
 * 호위. 대장이 서 있으면 대장에서 표적 쪽으로 70 나간 자리에 가서 선다.
 * 탄은 처음 닿는 닭에서 멈추니 대장을 겨눈 탄을 호위가 받는다. 꿰뚫는 연장과 돌아 들어가는 걸음이 답이다.
 * 대장이 없으면 제 발로 걸어온다. 제가 대장이 되면 그냥 쫓아온다.
 * 밀쳐낸 뒤 0.5초(recover)는 엔진에 맡겨 선 채로 둔다. e.data: howi_rest 숨 돌리기가 끝나는 때.
 */
export default defineEnemy({
  id: 'howi',
  name: { ko: '호위' },
  blurb: { ko: '대장 앞을 막아선다. 비키라고 해도 안 비킨다.' },
  lore: [{ ko: '방패는 솥뚜껑이다. 계림에도 솥은 있다.' }, { ko: '막을 대장이 없으면 제 발로 걸어온다.' }],
  tier: 'heavy',
  look: {
    body: 'tall',
    size: 44,
    palette: { body: P.henGrey, wing: P.ashDark },
    comb: 'spike',
    tail: 'stub',
    eye: 'angry',
    beak: 'hook',
    pattern: 'solid',
    extras: [
      { kind: 'armor', color: P.ash },
      { kind: 'helmet', color: P.ashDark },
      { kind: 'lidShield', color: P.henBlack, amount: 0.8 },
    ],
    gait: 0.3,
  },
  hp: 120,
  speed: 62,
  radius: 18,
  mass: 3.2,
  touch: 12,
  xp: 7,
  move: { kind: 'chase' },
  attacks: [{ kind: 'slam', cooldown: 4, range: [0, 80], windup: 0.55, radius: 70, damage: 12, recover: REST }],
  resist: { phys: 0.75 },
  onTick(e, ctx) {
    const news = flockWatch(e, ctx);
    if (e.anim === 'attack') e.data.howi_rest = ctx.time + REST;
    if (e.flockId < 0 || !free(e) || ctx.time < (e.data.howi_rest ?? 0)) return;
    const t = ctx.target(e);
    if (t === null) return;
    if (news === 'none' || news === 'lost') {
      ctx.moveToward(e, t.x, t.y, ALONE);
      ctx.setAnim(e, 'walk');
      return;
    }
    const id = e.data.fw_lid;
    if (id === undefined || id < 0 || id === e.id) return;
    const l = ctx.world.getEnemy(id);
    if (l === null || l.dead) return;
    const a = Math.atan2(t.y - l.y, t.x - l.x);
    const gx = l.x + Math.cos(a) * AHEAD;
    const gy = l.y + Math.sin(a) * AHEAD;
    if (Math.hypot(gx - e.x, gy - e.y) <= THERE) {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
    } else {
      ctx.moveToward(e, gx, gy, STEP);
      ctx.setAnim(e, 'walk');
    }
  },
});
