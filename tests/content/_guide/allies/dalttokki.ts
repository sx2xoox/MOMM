import { defineAlly } from '@/sim/registry';

const REACH = 220;
const SPEED = 170;
const POUND = 0.8;

/**
 * 달토끼. 가까운 닭에게 뛰어가 절굿공이로 찧는다. 닭이 없으면 주인 곁으로 돌아온다.
 * 재사용 시계는 ally.data 에 둔다: brain 의 ctx 는 부른 쪽의 것이라 ctx.mem · ctx.every 를 같이 부른 아군끼리 나눠 쓴다.
 */
export default defineAlly({
  id: 'guide-dalttokki',
  name: { ko: '달토끼' },
  rig: 'dalttokki',
  radius: 12,
  life: 8,
  brain(ally, ctx) {
    const pl = ctx.player;
    const t = ctx.nearestEnemy(ally.x, ally.y, REACH);
    const gx = t !== null ? t.x : pl.x;
    const gy = t !== null ? t.y : pl.y;
    const stop = t !== null ? t.radius + ally.radius : 40;
    const dx = gx - ally.x;
    const dy = gy - ally.y;
    const d = Math.hypot(dx, dy);
    // 위치는 직접 고친다 (아군은 주인 기기에서만 돈다)
    if (d > stop) {
      const step = Math.min(d - stop, SPEED * ctx.dt);
      ally.x += (dx / d) * step;
      ally.y += (dy / d) * step;
    }
    ally.data.cd = (ally.data.cd ?? 0) - ctx.dt;
    if (t === null || d > stop + 16 || ally.data.cd > 0) return;
    ally.data.cd = POUND;
    ctx.hit(t, { damage: 6, element: 'moon', knockback: 60 });
    ctx.fx('dust', t.x, t.y, { s: 0.6 });
  },
});
