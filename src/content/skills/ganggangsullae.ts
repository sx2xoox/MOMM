import { TAU } from '@/core/math';
import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import type { RingMem } from '../allies/chumkkun';
import { HIT_EVERY, RING_R } from '../allies/chumkkun';
import { fullMoon, mine, moonPhase } from './_lib';

/** 원이 도는 빠르기(rad/초) */
const SPIN = 2.2;
/** 비기: 꼬리 따기의 길이와 가장 크게 풀린 원 */
const TAIL = 1.6;
const TAIL_R = 210;

/** 단계별 춤꾼 수 · 체력 · 쓰러진 자리가 다시 차는 시간 */
const count = (lv: number): number => (lv >= 5 ? 8 : lv >= 3 ? 6 : 4);
const health = (lv: number): number => (lv >= 5 ? 48 : lv >= 3 ? 36 : 24);
const back = (lv: number): number => (lv >= 3 ? 3 : 5);

/**
 * 빈자리를 채운다. 처음 서는 자리(길목에 들어설 때, 단계가 올라 늘어난 자리)는 곧바로,
 * 쓰러진 자리는 쓰러진 것을 처음 본 때부터 5초(3단계부터 3초) 뒤에 선다. 서 있는 춤꾼 수를 돌려준다.
 */
function seat(ctx: PlayerCtx, m: RingMem): number {
  const lv = ctx.level;
  const n = count(lv);
  const have = mine(ctx, 'chumkkun');
  const filled = (m.filled ??= {});
  const down = (m.down ??= {});
  const pl = ctx.player;
  // 단계가 올라 체력이 늘었다: 서 있던 춤꾼도 늘어난 만큼 받는다(새로 서는 춤꾼과 같아지게)
  const hp = health(lv);
  const gain = hp - (m.hpAt ?? hp);
  if (gain > 0) for (const a of have) a.hp += gain;
  m.hpAt = hp;
  let up = have.length;
  for (let i = 0; i < n; i++) {
    if (have.some((a) => a.data.i === i)) continue;
    if (filled[i] === 1 && down[i] === undefined) down[i] = ctx.time;
    const fell = down[i];
    if (fell !== undefined && ctx.time < fell + back(lv)) continue;
    const a = ctx.summon('chumkkun', pl.x, pl.y, Infinity);
    if (a === null) continue;
    a.data.i = i;
    a.hp = hp;
    filled[i] = 1;
    delete down[i];
    up++;
  }
  return up;
}

/**
 * 강강술래. 늘 켜진 재주. 춤꾼들이 밤손님 둘레의 원을 돌며 닿는 닭을 밀어내고 닭의 탄을 대신 맞는다.
 * 원의 각도 · 크기 · 빠르기 · 치는 간격은 여기서 mem 에 적고, 춤꾼 두뇌(allies/chumkkun)가 읽어 제 자리에 선다.
 * 달이 차면 원이 넓어지고(2단계), 맞지 않으면 잦은 소리로 빨라지며(4단계), 보름에는 원이 풀려 휘돈다(비기).
 */
export default defineSkill({
  id: 'ganggangsullae',
  name: { ko: '강강술래' },
  desc: { ko: '춤꾼들이 둘레를 돌며 닭과 탄을 막는다.' },
  detail: [
    { ko: '춤꾼 넷 · 닿은 닭에 피해 3, 밀어낸다' },
    { ko: '춤꾼은 체력 24. 탄을 대신 맞는다' },
    { ko: '쓰러진 춤꾼은 5초 뒤 돌아온다' },
  ],
  element: 'moon',
  suit: 'moon',
  icon: { motif: 'ganggangsullae', variant: 2, tint: P.moon },
  cooldown: 0,
  levels: [
    { desc: { ko: '달이 찰수록 원이 넓어지고 세진다.' } },
    { desc: { ko: '여섯이 돈다. 빈자리가 빨리 찬다.' } },
    { desc: { ko: '맞지 않으면 점점 빨리 돈다.' } },
    { desc: { ko: '여덟이 돈다. 원이 온전하면 재주가 빨리 돈다.' } },
  ],
  awaken: {
    requires: 'dalmaji',
    name: { ko: '꼬리 따기' },
    desc: { ko: '보름마다 원이 풀려 채찍처럼 휘돈다.' },
  },
  onEnter(ctx) {
    seat(ctx, ctx.mem as RingMem);
  },
  update(ctx) {
    const m = ctx.mem as RingMem;
    const lv = ctx.level;
    const dt = ctx.dt;
    m.N = count(lv);
    // 4단계: 맞지 않는 동안 초당 0.1 씩 빨라진다(맞으면 hooks.onHurt 가 0 으로)
    const sp = (m.sp = lv >= 4 ? Math.min(1, (m.sp ?? 0) + 0.1 * dt) : 0);
    let spin = SPIN * (1 + sp);
    let every = HIT_EVERY / (1 + 0.5 * sp);
    let R = RING_R;
    let mul = 1;
    if (lv >= 2) {
      const ph = moonPhase(ctx);
      R = RING_R + 40 * ph;
      mul = 1 + ph;
    }
    if (ctx.awakened) {
      const pl = ctx.player;
      if (fullMoon(ctx)) {
        m.tail = ctx.time;
        ctx.fx('ring', pl.x, pl.y, { s: TAIL_R, c: P.moon });
        ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
      }
      const u = m.tail === undefined ? 1 : (ctx.time - m.tail) / TAIL;
      if (u < 1) {
        // 원이 풀렸다 돌아온다: 70 → 210 → 70
        R += (TAIL_R - R) * Math.sin(Math.PI * u);
        spin *= 2;
        mul *= 3;
        every = 0.2;
      }
    }
    m.th = ((m.th ?? 0) + spin * dt) % TAU;
    m.R = R;
    m.mul = mul;
    m.every = every;
    const up = seat(ctx, m);
    // 5단계: 여덟이 다 서 있는 동안 재주가 빨리 돈다. 바뀔 때만 건다(길목마다 처음 한 번은 다시 맞춘다)
    const full = lv >= 5 && up >= 8;
    if (m.full !== full) {
      m.full = full;
      ctx.setMods('h', full ? [{ stat: 'skillHaste', add: 0.15 }] : []);
    }
  },
  hooks: {
    onHurt(ctx) {
      (ctx.mem as RingMem).sp = 0;
    },
  },
});
