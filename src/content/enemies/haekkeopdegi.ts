import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { bossOf } from '../bosses/_kit';

/** 껍데기가 저절로 부서지기까지: windup 22 + fuse 2 = 24초. 발밑에 차오르는 원이 그 시계다 */
export const SHELL_LIFE = Object.freeze({ windup: 22, fuse: 2 });
export const SHELL_RADIUS = 48;

/**
 * 해 껍데기 — 어미의 곁닭 (docs/plan/bosses.md 13장 「해 껍데기」 · 14.3). 해에서 떨어진 조각이다.
 * 어미의 볕살은 껍데기에서 끊긴다(어미 스크립트가 ray 로 길이를 자른다). 껍데기 뒤가 그늘이다.
 * 밤손님의 탄도 막는다(맞는 닭이라 탄이 여기서 멈춘다). 닭의 탄은 지나간다.
 * 24초 뒤 저절로 부서진다(피해 0 의 burst 가 시계다). 체력 70. 우두머리가 쓰러져 엔진이 걷을 때는 조용히 사라진다.
 */
export default defineEnemy({
  id: 'haekkeopdegi',
  name: { ko: '해 껍데기' },
  blurb: { ko: '해에서 떨어진 조각이다. 뒤에 서면 볕이 안 든다.' },
  lore: [{ ko: '손을 대면 익을 만큼 뜨겁다.' }, { ko: '뒤에 숨으면 내 탄도 막힌다.' }],
  tier: 'heavy',
  look: {
    body: 'egg',
    size: 96,
    palette: { body: P.paperLit, mark: P.dawn },
    pattern: 'speckled',
    extras: [{ kind: 'crack', amount: 0.8 }],
    gait: 0,
  },
  hp: 70,
  speed: 0,
  radius: SHELL_RADIUS,
  mass: 1000000,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  noLeader: true,
  quietDeath: true,
  immune: ['stun', 'slow', 'freeze', 'burn', 'poison'],
  attacks: [{ kind: 'burst', cooldown: 99, range: [0, 99999], windup: SHELL_LIFE.windup, fuse: SHELL_LIFE.fuse, radius: SHELL_RADIUS, damage: 0, warmup: 0 }],
  onTick(e, ctx) {
    ctx.stop(e);
    // 시계가 도는 동안은 가만히 놓여 있다. 마지막 fuse 동안만 엔진의 떨림(windup)을 둔다
    const d = e.data;
    if (d.hk_born === undefined) d.hk_born = ctx.time;
    if (e.anim === 'windup' && ctx.time < d.hk_born + SHELL_LIFE.windup - 1e-6) ctx.setAnim(e, 'idle');
  },
  onDeath(e, ctx) {
    // 어미가 도로 앉은 뒤 엔진이 걷을 때는 아무것도 내지 않는다
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0) return;
    ctx.fx('shell', e.x, e.y - 30, { n: 10, s: 1.6, c: P.paperLit });
    ctx.fx('sfx', e.x, e.y, { str: 'egg_crack' });
  },
});
