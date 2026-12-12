import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { hideLife } from '../allies/sumeunbunsin';
import { dashBack, mine } from './_lib';

/** 숨바꼭질이 ctx.mem 에 적는 것: 숨은 동안의 보정을 걸어 두었는가 */
interface HideMem {
  hid?: boolean;
}

/** 5단계: 숨을 때 회피를 채우는 것은 이만큼에 한 번까지(무적이 이어 붙지 않게) */
const DASH_GAP = 2;

/** 숨은 동안의 보정: 치명타 확률 +20%, 2단계부터 이동 속도 +20%. off 면 걷는다 */
function hide(ctx: PlayerCtx, on: boolean): void {
  (ctx.mem as HideMem).hid = on;
  ctx.setMods('c', on ? [{ stat: 'critChance', add: 0.2 }] : []);
  ctx.setMods('m', on && ctx.level >= 2 ? [{ stat: 'moveSpeed', pct: 0.2 }] : []);
}

/**
 * 숨바꼭질. 제자리에 그림자 분신을 두고 숨는다. 졸개는 분신에게 몰리고, 술래(대장닭)만 밤손님을 찾으러 온다.
 * 들킴 · 못 찾음 · 붙잡기는 분신 두뇌(allies/sumeunbunsin)가 한다. 이 재주는 숨은 동안의 보정만 건다.
 * 보정은 setMods 라 길목을 넘어 남으니, 길목에 들어설 때(onEnter) 한 번 걷는다.
 */
export default defineSkill({
  id: 'sumbakkokjil',
  name: { ko: '숨바꼭질' },
  desc: { ko: '분신을 두고 숨는다. 술래는 대장닭뿐이다.' },
  detail: [
    { ko: '4초 동안 닭이 분신에게 몰린다' },
    { ko: '숨은 동안 치명타 확률 +20%' },
    { ko: '대장닭이 나를 찾아오면 들킨다' },
  ],
  element: 'shadow',
  suit: 'shadow',
  icon: { motif: 'sumbakkokjil', variant: 2, tint: P.shade },
  cooldown: 14,
  levels: [
    { desc: { ko: '숨은 동안 발이 빨라진다.' } },
    { desc: { ko: '분신에 몰려든 닭은 저주를 받는다.' } },
    { desc: { ko: '들키면 분신이 술래를 붙잡는다.' } },
    { desc: { ko: '더 오래 숨는다. 숨을 때 회피가 찬다.' } },
  ],
  awaken: {
    requires: 'dokkaebigamtu',
    name: { ko: '못 찾겠다 꾀꼬리' },
    desc: { ko: '끝까지 안 들키면 분신이 한 번 더 숨는다.' },
  },
  onEnter(ctx) {
    hide(ctx, false);
  },
  cast(ctx) {
    const pl = ctx.player;
    const a = ctx.summon('sumeunbunsin', pl.x, pl.y, hideLife(ctx.level));
    if (a === null) return;
    a.data.gen = 0;
    ctx.fx('ink', pl.x, pl.y, { s: 1.4, c: P.shade });
    ctx.fx('sfx', pl.x, pl.y, { str: 'swish' });
    hide(ctx, true);
    if (ctx.level >= 5) dashBack(ctx, DASH_GAP);
  },
  update(ctx) {
    if ((ctx.mem as HideMem).hid !== true) return;
    // 아직 숨어 있는 분신(들키지도 터지지도 않은 것)이 하나라도 있으면 그대로 둔다
    if (mine(ctx, 'sumeunbunsin').some((a) => a.life > 0 && (a.data.found ?? 0) === 0)) return;
    hide(ctx, false);
  },
});
