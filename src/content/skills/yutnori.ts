import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import { BACK, lapGauge, MO, YUT_COOLDOWN } from '../projectiles/p-yut';
import type { YutMem } from '../projectiles/p-yut';
import { densest, lead, soon } from './_lib';

/** 끗: 도 · 개 · 걸 · 윷 · 모 · 빽도 */
const FACES = [0, 1, 2, 3, 4, 5];
/** 윷가락 넷의 셈(열여섯에 하나씩). 4단계는 윷과 모가 여덟씩(서른에): 둘에 한 번꼴로 윷이나 모 */
const ODDS = [3, 6, 4, 1, 1, 1];
const ODDS_HOT = [3, 6, 4, 8, 8, 1];
const STICKS = 4;
const SCATTER = 24;

/**
 * 윷놀이. 닭이 가장 많은 곳에 윷가락 넷을 던진다. 떨어지면 나온 끗만큼 크게 터진다(도 60 · 10 … 모 160 · 50).
 * 윷 · 모는 한 번 더 던지고, 빽도는 한 걸음 물리는 대신 다음 윷이 일찍 오며 반드시 모다.
 * 터짐 · 칸 · 한 동 · 잡기는 윷가락(projectiles/p-yut)의 onExpire 가 한다. 판 내내 가는 칸은 ctx.counter('kan').
 */
export default defineSkill({
  id: 'yutnori',
  name: { ko: '윷놀이' },
  desc: { ko: '윷을 던진다. 나온 만큼 크게 터진다.' },
  detail: [
    { ko: '도 10 · 개 16 · 걸 24 · 윷 36 · 모 50' },
    { ko: '윷과 모는 한 번 더 던진다' },
    { ko: '빽도 다음은 반드시 모 · 재사용 8초' },
  ],
  element: 'phys',
  suit: 'luck',
  icon: { motif: 'yutnori', tint: P.gardenia },
  cooldown: YUT_COOLDOWN,
  levels: [
    { desc: { ko: '닭을 잡으면 다음 윷이 3초 빨리 온다.' } },
    { desc: { ko: '스무 칸을 가면 한 동 난다. 엽전 3.' } },
    { desc: { ko: '윷이나 모가 둘에 한 번꼴로 나온다.' } },
    { desc: { ko: '걸 위로는 맞은 닭이 넘어진다.' } },
  ],
  awaken: {
    requires: 'pandon',
    name: { ko: '넉동내기' },
    desc: { ko: '잡으면 한 번 더. 대장닭을 잡으면 모.' },
  },
  onEnter(ctx) {
    lapGauge(ctx);
  },
  cast(ctx) {
    const m = ctx.mem as YutMem;
    const c = densest(ctx, 340, 80);
    if (c === null) {
      m.pend = false;
      soon(ctx, 0.5);
      return;
    }
    m.chain = m.pend === true ? (m.chain ?? 1) + 1 : 1;
    m.pend = false;
    let face: number;
    if (m.force === true) {
      face = MO;
      m.force = false;
    } else {
      face = ctx.rng.weighted(FACES, ctx.level >= 4 ? ODDS_HOT : ODDS);
    }
    const pl = ctx.player;
    const at = lead(c, 0.5);
    // 넷 가운데 한 가락만 끗을 싣는다. 나머지는 겉모습
    const carrier = ctx.rng.int(0, STICKS - 1);
    for (let i = 0; i < STICKS; i++) {
      const tx = at.x + ctx.rng.range(-SCATTER, SCATTER);
      const ty = at.y + ctx.rng.range(-SCATTER, SCATTER);
      ctx.shoot({
        proj: 'p.yut',
        x: pl.x,
        y: pl.y,
        angle: Math.atan2(ty - pl.y, tx - pl.x),
        speed: 0,
        damage: 0,
        tx,
        ty,
        args: [i === carrier ? face : -1],
      });
    }
    ctx.fx('sfx', pl.x, pl.y, { str: face === BACK ? 'swish' : 'bak' });
    lapGauge(ctx);
  },
});
