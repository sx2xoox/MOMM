import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 딱총이 터지며 치는 범위. 떨어질 자리의 전조 원(lobTell)도 이 크기다 */
export const TTAKCHONG_BLAST = 40;
/** 체공 시간. 던지는 쪽의 전조와 맞춘다 */
export const TTAKCHONG_AIRTIME = 1.0;
/** 터지며 튀는 불씨: 반 칸(π/6) 돌려 쏜다. 이웃 딱총 자리로 곧장 가지 않게 */
export const TTAKCHONG_EMBERS = Object.freeze({ count: 6, speed: 180, damage: 7, turn: Math.PI / 6 });

/**
 * 딱총 (docs/plan/bosses.md 11장 「딱총」 · 14.1). 가짜 봉황이 「경사로다.」 하며 던진다. 1.0초 날아가 떨어지고,
 * 떨어진 자리 둘레 40 을 친 뒤 불씨 여섯을 사방으로 튀긴다. 날아가는 동안은 맞지 않는다.
 * 쏘는 쪽은 ctx.shoot 에 tx, ty 를 준다. 떨어질 자리의 전조 원은 엔진이 깐다(lobTell): 던진 닭의 단계가 바뀌어도
 * 날아가는 딱총과 함께 남는다. damage 가 터질 때의 피해다.
 * 불씨의 기준 각은 날아온 방향이다. 우두머리가 이미 쓰러졌으면 불꽃만 튄다.
 */
export default defineProjectile({
  id: 'eb.ttakchong',
  look: { shape: 'bolt', color: P.cinnabar, core: P.dawnHot, trail: 'spark', glow: 0.4, spin: 10 },
  radius: 12,
  motion: { kind: 'lob', airtime: TTAKCHONG_AIRTIME },
  lobTell: TTAKCHONG_BLAST,
  onExpireEnemy(p, ctx) {
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.fx('spark', p.x, p.y, { s: 1.4, c: P.dawnHot });
    ctx.fx('sfx', p.x, p.y, { str: 'bak' });
    if (owner === null || owner.dead || owner.hp <= 0) return;
    ctx.hurtPlayersIn(owner, p.x, p.y, TTAKCHONG_BLAST, p.damage);
    const f = TTAKCHONG_EMBERS;
    for (let i = 0; i < f.count; i++) {
      const a = p.angle + f.turn + (i / f.count) * Math.PI * 2;
      ctx.shoot(owner, { proj: 'eb.ember', x: p.x, y: p.y, angle: a, speed: f.speed, damage: f.damage });
    }
  },
});
