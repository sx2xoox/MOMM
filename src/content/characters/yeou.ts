import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { CLONE_LIFE } from '../allies/geurimja';
import { ar } from '../cards/_lib';

/** 꼬리는 아홉까지 */
const TAILS_MAX = 9;
/** 꼬리 하나에 재주 피해 +5% */
const TAIL_PCT = 0.05;
/** 재주가 나가도 꼬리는 이만큼에 하나만 선다 */
const TAIL_GAP = 4;
/** 맞으면 이만큼 잃는다 */
const TAIL_LOSS = 3;
/** 재주넘기: 이 시간 동안 재주 재사용이 세 배로 흐른다(제 흐름 1 + 덤 2) */
const FLIP_TIME = 6;
const FLIP_EXTRA = 2;
const FLIP_IFRAMES = 0.6;
const FLIP_RING = 90;

interface Mem {
  /** 다음 꼬리가 설 수 있는 때 */
  next?: number;
  /** 재주넘기가 끝나는 때 */
  flip?: number;
}

/** 꼬리 수를 판의 보정(재주 피해)과 화면의 점으로 옮긴다. 꼬리는 ctx.counter 라 판 내내 남는다 */
function showTails(ctx: PlayerCtx, n: number): void {
  ctx.setMods('tails', n > 0 ? [{ stat: 'skillPower', pct: TAIL_PCT * n }] : []);
  ctx.gauge('tails', { value: n, max: TAILS_MAX });
}

/**
 * 여우. 연장은 거들 뿐이고 재주로 잡는다. 맞지 않는 것이 곧 피해량이다.
 * 아홉 꼬리: 재주가 나갈 때 4초에 하나씩 꼬리가 서고(재주 피해 +5%씩, 아홉까지), 맞으면 셋을 잃는다.
 * 회피는 걷지 않고 깜빡 사라진다. 떠난 자리에 그림자 분신이 1.5초 서서 닭의 눈길을 끈다.
 * 재주넘기: 0.6초 맞지 않고, 6초 동안 재주 넷의 재사용이 세 배로 흐른다(패시브의 onActive · onTick 이 잇는다).
 */
export default defineCharacter({
  id: 'yeou',
  name: { ko: '여우' },
  epithet: { ko: '구슬 가진 것' },
  blurb: [{ ko: '꼬리가 몇인지 세어 본 닭은 없다.' }, { ko: '연장은 거들 뿐이다. 재주로 잡는다.' }],
  rig: 'yeou',
  base: { maxHp: 85, moveSpeed: 195 },
  weapon: 'yeouguseul',
  altWeapons: ['banditbul', 'bangul', 'meokmul'],
  titles: [{ ko: '꼬리가 일곱' }, { ko: '꼬리가 여덟' }, { ko: '아홉 꼬리 다 핀 것' }],
  startSkill: 'sumbakkokjil',
  unlock: 'ach.munteok',
  passive: {
    name: { ko: '아홉 꼬리' },
    desc: { ko: '재주를 쓸수록 꼬리가 는다. 맞으면 준다.' },
    detail: [
      { ko: '꼬리 하나에 재주 피해 +5%. 아홉까지' },
      { ko: '4초에 하나씩 는다. 맞으면 셋을 잃는다' },
      { ko: '회피한 자리에 분신이 잠깐 남는다' },
    ],
    hooks: {
      onNodeEnter(ctx) {
        showTails(ctx, ctx.counter('tails'));
      },
      onDash(ctx) {
        // 회피가 시작되는 틱: 밤손님은 아직 떠나기 전 자리에 있다
        const pl = ctx.player;
        ctx.summon('geurimja', pl.x, pl.y, CLONE_LIFE);
        ctx.fx('ink', pl.x, pl.y, { s: 0.7, c: P.shade });
      },
      onSkill(ctx) {
        const m = ctx.mem as Mem;
        if (ctx.counter('tails') >= TAILS_MAX || ctx.time < (m.next ?? 0)) return;
        const n = ctx.counter('tails', 1);
        m.next = ctx.time + TAIL_GAP;
        showTails(ctx, n);
        const pl = ctx.player;
        ctx.fx('text', pl.x, pl.y - 34, { str: String(n), c: P.shade });
        if (n === TAILS_MAX) ctx.say({ ko: '아홉.' });
      },
      onHurt(ctx) {
        const had = ctx.counter('tails');
        if (had <= 0) return;
        showTails(ctx, ctx.counter('tails', -Math.min(TAIL_LOSS, had)));
        const pl = ctx.player;
        ctx.fx('ink', pl.x, pl.y, { s: 1, c: P.shade });
      },
      onActive(ctx) {
        (ctx.mem as Mem).flip = ctx.time + FLIP_TIME;
      },
      onTick(ctx) {
        if (!(((ctx.mem as Mem).flip ?? 0) > ctx.time)) return;
        // 재주 id 를 꼭 준다: 주지 않으면 고유 재주의 재사용까지 당겨진다
        for (const s of ctx.player.skills) ctx.refund(FLIP_EXTRA * ctx.dt, s.defId);
      },
    },
  },
  active: {
    name: { ko: '재주넘기' },
    desc: { ko: '한 바퀴 넘는다. 재주가 전부 빨리 돈다.' },
    detail: [{ ko: '6초 동안 재주 재사용이 3배로 흐른다' }, { ko: '넘는 0.6초 동안은 맞지 않는다' }, { ko: '재사용 20초' }],
    cooldown: 20,
    icon: { motif: 'pinwheel', variant: 1, tint: P.shade },
    cast(ctx) {
      const pl = ctx.player;
      ctx.addIframes(FLIP_IFRAMES);
      ctx.fx('ring', pl.x, pl.y, { s: ar(ctx, FLIP_RING), c: P.shade });
      ctx.fx('ink', pl.x, pl.y, { s: 1.4, c: P.shade });
      ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
    },
  },
  dash: { dist: 150, time: 0.1, iframes: 0.3, cooldown: 2.4, charges: 1 },
});
