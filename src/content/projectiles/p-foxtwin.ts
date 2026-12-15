import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Projectile, WorldView } from '@/sim/types';

/** 큰 구슬 둘레를 도는 반지름과 빠르기(초당 rad) */
const ORBIT = 50;
const SPIN = 5;

/** 큰 구슬을 찾는다. args[1] 에 지난번 자리를 적어 두어 보통은 한 번에 찾는다 */
function bigOrb(p: Projectile, world: WorldView): Projectile | null {
  const id = p.args[0];
  const arr = world.projectiles;
  const hint = arr[p.args[1] ?? 0];
  if (hint !== undefined && hint.id === id) return hint.dead ? null : hint;
  for (let i = 0; i < arr.length; i++) {
    const q = arr[i];
    if (q !== undefined && q.id === id) {
      p.args[1] = i;
      return q.dead ? null : q;
    }
  }
  return null;
}

/**
 * 여우구슬 5단계의 짝 구슬. 큰 구슬 둘레 50 을 초당 5 rad 로 돌고, 큰 구슬이 사라지면 같이 사라진다.
 * args = [큰 구슬의 탄 번호, 찾기 도움 자리, 처음 각도]. 0.25초마다 같은 닭을 다시 친다. 닳지 않는다.
 */
export default defineProjectile({
  id: 'p.foxtwin',
  look: { shape: 'orb', scale: 0.6, color: P.shade, core: P.moon, trail: 'none', glow: 0.7 },
  radius: 14,
  rehit: 0.25,
  ghost: true,
  update(p, world) {
    const big = bigOrb(p, world);
    if (big === null) {
      p.life = 0;
      return;
    }
    const a = (p.args[2] ?? 0) + SPIN * p.age;
    p.x = big.x + Math.cos(a) * ORBIT;
    p.y = big.y + Math.sin(a) * ORBIT;
    // 도는 방향으로 민다
    p.angle = a + Math.PI / 2;
    p.speed = SPIN * ORBIT;
  },
  onHit: () => false,
});
