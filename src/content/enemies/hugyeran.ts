import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';
import { flockWatch, free } from './_flock';

/** e.data.hg_state: 잠든 알 · 깨어나는 중 · 깬 알 */
const ASLEEP = 0;
const WAKING = 1;
const AWAKE = 2;
/** 깨어나는 데 걸리는 시간 */
const WAKE_FOR = 1;
/** 깬 알이 굴러 다가가는 빠르기(정의 속도 120 의 배율 → 60) */
const CREEP = 0.5;
/**
 * 굴러 박기: 전조 선(길이 · 폭 · 0.45초), 구르는 시간과 빠르기(120 × 6 = 720), 몸 판정 반지름과 피해.
 * 몸이 선 밖으로 나가지 않게 len − hitR 까지만 구른다(빠르게 하는 수식어가 붙어도 전조 선을 넘지 않는다).
 */
const ROLL = Object.freeze({ len: 420, width: 36, line: 0.45, time: 0.56, speed: 6, hitR: 20, damage: 13 });
/** 이만큼 앞이 막혔으면 소품이나 벽에 부딪힌 것으로 친다 */
const FEEL = 6;

/** 굴러 박기. 깬 알만 구른다. 잠들었거나 깨어나는 중이면 바로 끝낸다(공격에 조건을 걸 수 없어서 여기서 가른다) */
function* roll(e: Enemy, ctx: EnemyCtx): Script {
  if (e.data.hg_state !== AWAKE) return;
  // 기절 · 빙결 중에는 스크립트가 멈추고 선만 걷힌다. 한 틱 넘게 늦게 돌았으면 그 사이 굳어 있었던 것이다
  const held = (since: number, wait: number): boolean => ctx.time - since > wait + 1.5 * ctx.dt;
  // 방향은 선을 깔 때 굳는다. 기다리는 사이 굳었으면 선을 다시 깔고 처음부터 기다린다
  let a = 0;
  for (;;) {
    a = ctx.aim(e);
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      angle: a,
      shape: { kind: 'line', len: ROLL.len, width: ROLL.width },
      visual: 'telegraph',
      delay: ROLL.line,
      duration: 0,
      damage: 0,
    });
    ctx.setAnim(e, 'windup');
    const t0 = ctx.time;
    yield ROLL.line;
    if (!held(t0, ROLL.line)) break;
  }
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  ctx.setAnim(e, 'attack');
  const x0 = e.x;
  const y0 = e.y;
  const far = 2000;
  let px = e.x;
  let py = e.y;
  let last = ctx.time;
  for (let t = 0; t < ROLL.time; t += ctx.dt) {
    // 구르다 굳었으면 거기서 멈춘다: 풀린 뒤 선 없이 마저 구르지 않는다(엔진의 돌진과 같다)
    if (held(last, 0)) return;
    last = ctx.time;
    // 다음 한 걸음(지난 틱에 간 만큼)이 선 끝을 넘으면 여기서 멈춘다
    const step = Math.hypot(e.x - px, e.y - py);
    if (Math.hypot(e.x - x0, e.y - y0) + step > ROLL.len - ROLL.hitR) return;
    px = e.x;
    py = e.y;
    if (ctx.world.blocked(e.x + ux * FEEL, e.y + uy * FEEL, e.radius)) {
      ctx.fx('dust', e.x, e.y, { a: a + Math.PI, s: 0.9 });
      return;
    }
    ctx.moveToward(e, e.x + ux * far, e.y + uy * far, ROLL.speed);
    ctx.hurtPlayersIn(e, e.x, e.y, ROLL.hitR, ROLL.damage);
    yield 0;
  }
}

/**
 * 후계란. 무리가 품고 다니는 다음 대장감이다. 잠든 동안에는 움직이지도 치지도 않는다(피해는 그대로 받는다).
 * 대장이 쓰러진 것을 알면(무리가 굳었다 풀리는 때) 1초 동안 깨어나 체력을 가득 채우고, 그 뒤로는 굴러 다가와 들이받는다.
 * 굴러 박기의 전조는 몸짓 0.55초 + 바닥의 선 0.45초다. 무리 없이 나온 후계란은 처음부터 깨어 있다.
 * 걸음새는 chase 로 두고 onTick 이 덮어쓴다: 잠든 알은 세우고, 깬 알은 절반 빠르기(60)로 굴린다.
 * e.data: hg_state 잠듦 0 · 깨어나는 중 1 · 깸 2, hg_at 깨어나기가 끝나는 때.
 */
export default defineEnemy({
  id: 'hugyeran',
  name: { ko: '후계란' },
  blurb: { ko: '대장이 쓰러지면 깨어난다. 먼저 깨 두면 좋다.' },
  lore: [{ ko: '무리가 품고 다니는 알이다. 다음 대장감이다.' }, { ko: '대장감이라는 말은 알이 가장 먼저 듣는다.' }],
  tier: 'grunt',
  look: {
    body: 'egg',
    size: 34,
    palette: { body: P.henCream, mark: P.henBrown },
    comb: 'none',
    tail: 'none',
    eye: 'closed',
    beak: 'none',
    pattern: 'speckled',
    extras: [{ kind: 'crownGold', color: P.ochre, amount: 0.3 }],
    gait: 0.2,
  },
  hp: 45,
  speed: 120,
  radius: 16,
  mass: 2,
  touch: 0,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [{ kind: 'script', cooldown: 2.4, range: [0, 480], windup: 0.55, recover: 0.5, run: roll }],
  onTick(e, ctx) {
    const d = e.data;
    const first = d.fw_lid === undefined;
    const news = flockWatch(e, ctx);
    if (d.hg_state === undefined) d.hg_state = e.flockId < 0 ? AWAKE : ASLEEP;
    // 대장이 사라졌거나(바뀐 것도 앞 대장이 쓰러진 것이다), 처음부터 없었거나, 제가 대장이 됐다
    if (d.hg_state === ASLEEP && (news === 'lost' || news === 'crowned' || e.leader || (first && news === 'none'))) {
      d.hg_state = WAKING;
      d.hg_at = ctx.time + WAKE_FOR;
      ctx.fx('shell', e.x, e.y, { n: 6, s: 1.4, c: P.henCream });
      ctx.fx('ring', e.x, e.y, { c: P.dawn, s: 50 });
    }
    if (d.hg_state === WAKING && ctx.time >= (d.hg_at ?? 0)) {
      ctx.heal(e, e.maxHp);
      d.hg_state = AWAKE;
    }
    if (d.hg_state !== AWAKE) {
      // 잠든 알과 깨어나는 알은 제자리에 있는다. 헛도는 공격 판단의 전조도 가린다
      ctx.stop(e);
      ctx.setAnim(e, d.hg_state === WAKING ? 'windup' : 'idle');
      return;
    }
    if (!free(e)) return;
    const t = ctx.target(e);
    if (t === null) return;
    ctx.moveToward(e, t.x, t.y, CREEP);
    ctx.setAnim(e, 'walk');
  },
  onDeath(e, ctx) {
    ctx.fx('shell', e.x, e.y, { n: 8, s: 1.5, c: P.henCream });
  },
});
