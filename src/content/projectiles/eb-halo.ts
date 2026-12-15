import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 쏜 닭에서 불티까지의 거리 */
export const HALO_RADIUS = 84;

/**
 * 해무리 불티. 쏜 닭 둘레를 돈다(args[0] = 시작 각도, 초당 2 rad). 벽과 소품을 지난다.
 * 밤손님에게 닿으면 그 한 알만 꺼진다. 쏜 닭이 쓰러지면 남은 불티도 다 꺼진다.
 * 쏘는 쪽은 speed 0 · life 로 돌 시간을 준다.
 */
export default defineProjectile({
  id: 'eb.halo',
  look: { shape: 'flame', color: P.vermilion, core: P.dawn, trail: 'spark', glow: 0.6 },
  radius: 8,
  motion: { kind: 'orbit', radius: HALO_RADIUS, angVel: 2 },
  ghost: true,
});
