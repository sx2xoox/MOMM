import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import type { DriveMem } from '../allies/dongchae';
import { LIFE, quarry, REACH } from '../allies/dongchae';
import { alive, due, flockMates, soon } from './_lib';

const COOLDOWN = 10;
/** 비기: 대장이 떨어진 무리가 주저앉는다 */
const SIT: StatusApply = { id: 'stun', power: 1, duration: 2 };
const SIT_REACH = 260;

/**
 * 차전놀이. 동채를 불러 대장닭(없으면 가장 큰 닭)에게 보낸다. 달리기 · 길 트기 · 들이받기는 동채 두뇌(allies/dongchae)가 한다.
 * 이 재주의 update 는 들이받은 닭을 2초 동안 지켜본다: 그 사이에 쓰러지면 이긴 것이다(2단계 · 5단계 · 비기).
 */
export default defineSkill({
  id: 'chajeon',
  name: { ko: '차전놀이' },
  desc: { ko: '동채가 대장닭에게 달려가 들이받는다.' },
  detail: [
    { ko: '대장닭에 피해 48 · 기절 1초' },
    { ko: '길을 막는 닭은 피해 6을 받고 밀려난다' },
    { ko: '대장닭이 없으면 가장 큰 닭에게 간다' },
  ],
  element: 'moon',
  suit: 'moon',
  icon: { motif: 'chajeon', variant: 1, tint: P.moon },
  cooldown: COOLDOWN,
  unlock: 'ach.nedaejjae',
  levels: [
    { desc: { ko: '대장닭이 쓰러지면 재사용이 절반 돌아온다.' } },
    { desc: { ko: '밀려난 닭이 넘어진다.' } },
    { desc: { ko: '동채가 대장닭을 들어 올렸다 내리꽂는다.' } },
    { desc: { ko: '대장닭이 쓰러지면 다음 대장닭으로 달린다.' } },
  ],
  awaken: {
    requires: 'daldochamyeon',
    name: { ko: '대장 떨구기' },
    desc: { ko: '대장닭이 떨어지면 무리가 그 자리에 주저앉는다.' },
  },
  cast(ctx) {
    const pl = ctx.player;
    const t = quarry(ctx, pl.x, pl.y);
    if (t === null) {
      soon(ctx, 0.5);
      return;
    }
    // 밤손님 뒤에서 출발한다
    const a = ctx.summon('dongchae', pl.x - Math.cos(pl.aim) * 40, pl.y - Math.sin(pl.aim) * 40, LIFE);
    if (a === null) return;
    a.data.t = t.id;
    a.data.w = 0;
    ctx.fx('sfx', pl.x, pl.y, { str: 'buk_dung' });
  },
  update(ctx) {
    due(ctx);
    const m = ctx.mem as DriveMem;
    const win = m.win;
    if (win === undefined) return;
    const e = alive(ctx, win.id);
    if (e !== null) {
      if (ctx.time >= win.until) m.win = undefined;
      else {
        win.x = e.x;
        win.y = e.y;
      }
      return;
    }
    // 들이받은 닭이 2초 안에 쓰러졌다: 이겼다
    m.win = undefined;
    const lv = ctx.level;
    if (lv >= 2) ctx.refundSelf(COOLDOWN / (1 + ctx.stat('skillHaste')) / 2);
    if (ctx.awakened && win.leader === 1) {
      for (const f of flockMates(ctx, win.flock, win.x, win.y, SIT_REACH)) {
        ctx.applyStatus(f, SIT);
        // 3차 저울: 22 → 60 (대장닭을 이겨 떨군 드문 때의 값)
        ctx.hit(f, { damage: 60, element: 'moon' });
      }
      ctx.fx('ring', win.x, win.y, { s: SIT_REACH, c: P.moon });
    }
    if (lv < 5 || win.w !== 0) return;
    // 5단계: 그 자리에서 동채가 하나 더 나와 다음 대장닭으로 달린다(한 번에 한 번만)
    const next = ctx.nearestEnemy(win.x, win.y, REACH, (o) => o.leader);
    if (next === null) return;
    const again = ctx.summon('dongchae', win.x, win.y, LIFE);
    if (again === null) return;
    again.data.t = next.id;
    again.data.w = 1;
  },
});
