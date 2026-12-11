import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 다음 돌려 굽기가 도는 쪽(+1 · −1). 쓸 때마다 뒤집힌다. 처음은 +1 */
const DIR = 'jg_dir';
/** 돌려 굽기의 전조 0.7초 가운데 엔진이 맡는 몫. 나머지는 스크립트가 꼬치를 돌리며 보인다 */
const WIND_ENGINE = 0.35;
const WIND_SPIN = 0.7 - WIND_ENGINE;

/**
 * 돌려 굽기. 불씨 팔 셋(120° 간격)이 2.4초 동안 4.1 rad 를 돈다. 팔은 밤손님보다 빨리 돌아서 따라잡힌다.
 * 도는 쪽으로 같이 걸으면 팔을 한 번만 넘고, 거슬러 가면 세 번 넘는다. 쓸 때마다 도는 쪽이 바뀐다.
 * 전조의 뒤 절반 동안 꼬치 끝 불티가 도는 쪽으로 먼저 돈다. 엔진은 닭이 바라보는 쪽(e.facing)을 콘텐츠에 내주지 않아서,
 * 몸을 돌리는 대신 불티로 보인다.
 */
function* spitRoast(e: Enemy, ctx: EnemyCtx): Script {
  const dir = (e.data[DIR] ?? 1) >= 0 ? 1 : -1;
  e.data[DIR] = -dir;
  ctx.setAnim(e, 'windup');
  let phi = ctx.aim(e);
  const ring = e.radius + 10;
  const end = ctx.time + WIND_SPIN;
  let n = 0;
  while (ctx.time < end - 1e-6) {
    ctx.stop(e);
    if (n % 3 === 0) {
      ctx.fx('spark', e.x + Math.cos(phi) * ring, e.y + Math.sin(phi) * ring, { n: 3, a: phi + (dir * Math.PI) / 2, c: P.dawn, s: 0.8 });
      phi += dir * 0.55;
    }
    n++;
    yield 0;
  }
  ctx.setAnim(e, 'attack');
  ctx.pattern(e, { shape: 'spiral', proj: 'eb.ember', count: 3, repeat: 18, interval: 0.14, rotate: 0.24 * dir, speed: 165, damage: 7, range: 460 });
  const done = ctx.time + 2.6;
  while (ctx.time < done - 1e-6) {
    ctx.stop(e);
    yield 0;
  }
}

/** 전기구이. 이경의 사냥감. 돌면서 불씨를 뿌린다. 도는 쪽으로 같이 돌면 된다. 머리가 없어 기절하지 않는다. */
export default defineEnemy({
  id: 'jeongigui',
  name: { ko: '전기구이' },
  blurb: { ko: '돈다. 다 익어도 돈다.' },
  lore: [{ ko: '골목 어귀 트럭에서 내려온 뒤로 멈춘 적이 없다.' }, { ko: '기름이 떨어지는 쪽이 앞이다.' }],
  tier: 'elite',
  look: {
    body: 'roast',
    size: 56,
    palette: { body: P.batter, mark: P.glaze },
    comb: 'none',
    tail: 'none',
    eye: 'none',
    beak: 'none',
    pattern: 'glaze',
    extras: [{ kind: 'skewer', amount: 1 }],
    aura: { kind: 'flame', color: P.persimmon },
    gait: 0.5,
  },
  hp: 460,
  speed: 70,
  radius: 24,
  mass: 4,
  touch: 13,
  xp: 40,
  move: { kind: 'orbit', radius: 240 },
  immune: ['stun'],
  resist: { fire: 0.5 },
  attacks: [
    // 돌려 굽기 (글로 읽는 공격). 전조 0.7초 = 엔진 0.35 + 꼬치 돌리기 0.35
    { kind: 'script', cooldown: 7.5, warmup: 2, range: [0, 520], windup: WIND_ENGINE, recover: 0.8, run: spitRoast },
    // 굴러 박기
    { kind: 'charge', cooldown: 5, range: [160, 460], windup: 0.6, speed: 560, dist: 420, damage: 15, recover: 0.7 },
    // 기름 흘리기: 불이 아니라 미끄러운 기름이다. 밟으면 발이 느려지고, 그 사이에 굴러 박기가 온다
    {
      kind: 'zone',
      at: 'target',
      cooldown: 6,
      warmup: 3,
      range: [0, 480],
      windup: 0.5,
      recover: 0.3,
      zone: { shape: { kind: 'circle', r: 100 }, visual: 'web', color: P.glaze, delay: 0.8, duration: 5, damage: 0, slow: 0.45 },
    },
  ],
});
