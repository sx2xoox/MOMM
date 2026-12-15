import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { CUT_AT, DIVE_TIME } from '../allies/yeon';
import type { KiteMem } from '../allies/yeon';
import { mine } from './_lib';

/** 5단계: 내리꽂을 닭을 찾는 거리(긴 줄 연 둘레) · 다시 내리꽂기까지 */
const DIVE_REACH = 180;
const DIVE_REST = 3;

/** 연이 모자라면 띄운다: 긴 줄 하나, 4단계부터 짧은 줄 하나 더. 내내 떠 있다 */
function ensure(ctx: PlayerCtx): void {
  const have = mine(ctx, 'yeon');
  const pl = ctx.player;
  const want = ctx.level >= 4 ? [0, 1] : [0];
  for (const short of want) {
    if (have.some((a) => (a.data.short ?? 0) === short)) continue;
    const a = ctx.summon('yeon', pl.x, pl.y, Infinity);
    if (a === null) continue;
    a.data.short = short;
    a.data.c = -1;
    a.data.g = 0;
  }
  if (ctx.awakened) ctx.gauge('cut', { value: (ctx.mem as KiteMem).cut ?? 0, max: CUT_AT, style: 'bar' });
}

/**
 * 연날리기. 늘 켜진 재주. 연(아군)을 띄워 두면, 줄이 밤손님에서 연까지 0.3초마다 닭을 벤다.
 * 연은 끌려다니므로 달리면 지나온 길 뒤에 놓인다: 쫓아오는 닭이 줄에 걸리고, 달리는 쪽을 꺾으면 줄이 떼를 훑는다.
 * 걸음 · 베기 · 우는 닭 쫓기 · 비기의 끊기는 연의 두뇌(allies/yeon)가 한다. 이 파일은 연을 세우고 5단계의 내리꽂기를 시킨다.
 */
export default defineSkill({
  id: 'yeonnalligi',
  name: { ko: '연날리기' },
  desc: { ko: '연을 띄운다. 연줄에 걸린 닭이 베인다.' },
  detail: [
    { ko: '연은 줄 길이 200 뒤에서 끌려온다' },
    { ko: '줄에 닿은 닭에 피해 2, 0.35초마다' },
    { ko: '달리는 쪽을 바꾸면 줄이 닭을 훑는다' },
  ],
  element: 'wind',
  suit: 'wind',
  icon: { motif: 'yeonnalligi', tint: P.jade },
  cooldown: 0,
  levels: [
    { desc: { ko: '줄에 걸린 닭은 발이 느려진다.' } },
    { desc: { ko: '우는 닭이 있으면 연이 그 머리 위로 간다.' } },
    { desc: { ko: '연이 둘 뜬다. 짧은 줄 하나가 더 벤다.' } },
    { desc: { ko: '회피하면 연이 곤두박질쳐 내리꽂힌다.' } },
  ],
  awaken: {
    requires: 'yeonjul',
    name: { ko: '액막이연' },
    desc: { ko: '열두 번 베면 줄을 끊는다. 날아간 연이 닭을 꿰뚫는다.' },
  },
  onEnter(ctx) {
    ensure(ctx);
  },
  update(ctx) {
    if (ctx.every('kite', 0.25)) ensure(ctx);
  },
  hooks: {
    onDash(ctx) {
      if (ctx.level < 5) return;
      const m = ctx.mem as KiteMem;
      if ((m.dive ?? -Infinity) > ctx.time) return;
      const kite = mine(ctx, 'yeon').find((a) => (a.data.short ?? 0) !== 1);
      if (kite === undefined || (kite.data.dv ?? 0) > 0) return;
      const t = ctx.nearestEnemy(kite.x, kite.y, DIVE_REACH);
      if (t === null) return;
      m.dive = ctx.time + DIVE_REST;
      kite.data.dv = DIVE_TIME;
      kite.data.tx = t.x;
      kite.data.ty = t.y;
      kite.data.c = -1;
    },
  },
});
