import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import { ar, crowing, lv } from '../weapons/_lib';

/** 한 대: 이만큼 뜸을 들이면 한 방이 찬다. 맞으면 이만큼 늦어진다 */
const BREW = 6;
const HURT_SETBACK = 2;
/** 앞발: 부채꼴 너비(rad) · 반지름 */
const PAW_ARC = 1.4;
const PAW_R = 190;
/** 회피: 지나간 길 둘레의 닭이 겁을 먹는다 */
const AWE_R = 130;
/** 어흥 */
const ROAR_R = 420;

interface PassiveMem {
  /** 한 방의 뜸(초). BREW 면 찼다 */
  g?: number;
  /** 이번 회피에 이미 겁준 닭 */
  seen?: Record<number, 1>;
}

/** 호랑이. 담뱃대 연기 사이로 6초마다 크게 한 방이 나간다. 지나가면 닭이 굳고, 어흥 한 번에 울음이 끊긴다. */
export default defineCharacter({
  id: 'horangi',
  name: { ko: '호랑이' },
  epithet: { ko: '담배 피우던 것' },
  blurb: [{ ko: '옛날 얘기에 나오는 그 호랑이다.' }, { ko: '한 대 피우고 나면 한 방이 나온다.' }],
  rig: 'horangi',
  base: { maxHp: 130, moveSpeed: 180 },
  weapon: 'dambaetdae',
  altWeapons: ['dokkaebibul', 'godeureum', 'hwal'],
  titles: [{ ko: '산을 내려온 것' }, { ko: '옛날 옛적 그것' }, { ko: '담배 끊은 것' }],
  startSkill: 'bulkkonnori',
  unlock: 'ach.ilgopsonnim',
  passive: {
    name: { ko: '한 대' },
    desc: { ko: '뜸을 들였다가 크게 한 방 친다.' },
    detail: [{ ko: '6초마다 한 방이 찬다' }, { ko: '찬 뒤 연장을 쏘면 앞발이 나간다. 피해 55' }, { ko: '맞으면 2초 늦어진다' }],
    hooks: {
      onNodeEnter(ctx) {
        (ctx.mem as PassiveMem).g = 0;
        ctx.gauge('g', { value: 0, max: BREW, style: 'bar' });
      },
      onTick(ctx) {
        const mem = ctx.mem as PassiveMem;
        const pl = ctx.player;
        const g = mem.g ?? 0;
        if (g < BREW) {
          mem.g = Math.min(BREW, g + ctx.dt);
          if (mem.g >= BREW) ctx.fx('sfx', pl.x, pl.y, { str: 'jg_kung' });
          ctx.gauge('g', { value: mem.g, max: BREW, style: 'bar' });
        } else if (ctx.every('puff', 0.5)) {
          // 찬 동안 머리 위로 연기가 오른다
          ctx.fx('dust', pl.x, pl.y - 30, { s: 0.6, n: 2, c: P.white });
        }
        if (pl.dashT <= 0) return;
        // 지나가는 길 둘레의 닭이 겁을 먹고 굳는다. 피해는 없다
        const seen = (mem.seen ??= {});
        const near = ctx.enemiesIn(pl.x, pl.y, AWE_R).slice();
        for (const e of near) {
          if (seen[e.id] === 1 || e.dead) continue;
          seen[e.id] = 1;
          ctx.applyStatus(e, { id: 'stun', power: 1, duration: 0.5 });
        }
      },
      onDash(ctx) {
        (ctx.mem as PassiveMem).seen = {};
      },
      onHurt(ctx) {
        const mem = ctx.mem as PassiveMem;
        const g = mem.g ?? 0;
        // 다 찬 한 방은 맞아도 꺼지지 않는다
        if (g >= BREW) return;
        mem.g = Math.max(0, g - HURT_SETBACK);
        ctx.gauge('g', { value: mem.g, max: BREW, style: 'bar' });
      },
      onFire(ctx, ev) {
        const mem = ctx.mem as PassiveMem;
        if ((mem.g ?? 0) < BREW) return;
        mem.g = 0;
        ctx.gauge('g', { value: 0, max: BREW, style: 'bar' });
        const pl = ctx.player;
        const r = ar(ctx, PAW_R);
        ctx.hitCone(pl.x, pl.y, ev.angle, PAW_ARC, r, {
          damage: lv(ctx, 55),
          element: 'phys',
          knockback: 500,
          status: [{ id: 'stun', power: 1, duration: 0.6 }],
        });
        ctx.fx('slash', pl.x, pl.y, { a: ev.angle, s: r, c: P.white });
        ctx.fx('shake', pl.x, pl.y, { s: 0.35 });
        ctx.fx('sfx', pl.x, pl.y, { str: 'hit_hard' });
      },
      onActive(ctx) {
        // 어흥 뒤에는 한 방이 바로 찬다
        (ctx.mem as PassiveMem).g = BREW;
        ctx.gauge('g', { value: BREW, max: BREW, style: 'bar' });
      },
    },
  },
  active: {
    name: { ko: '어흥' },
    desc: { ko: '크게 운다. 둘레 닭이 굳고, 우는 닭은 네 배로 맞는다.' },
    detail: [{ ko: '둘레 420의 닭이 1.5초 굳는다. 피해 20' }, { ko: '우는 닭은 네 배로 맞는다' }, { ko: '한 방이 바로 찬다 · 재사용 18초' }],
    cooldown: 18,
    icon: { motif: 'bell' },
    cast(ctx) {
      const pl = ctx.player;
      const r = ar(ctx, ROAR_R);
      const base = lv(ctx, 20);
      // 돌면서 hit 이 또 부를 수 있으니 먼저 베껴 둔다
      const near = ctx.enemiesIn(pl.x, pl.y, r).slice();
      for (const e of near) {
        if (e.dead) continue;
        // 피해가 울음을 깎고, 기절이 울음을 멈춘다
        ctx.hit(e, { damage: base * (crowing(e) ? 4 : 1), element: 'phys', status: [{ id: 'stun', power: 1, duration: 1.5 }] });
      }
      ctx.fx('ring', pl.x, pl.y, { s: r * 0.55, c: P.white });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.white });
      ctx.fx('shake', pl.x, pl.y, { s: 0.5 });
      ctx.fx('sfx', pl.x, pl.y, { str: 'jing' });
      ctx.say({ ko: '어흥.' });
    },
  },
  dash: { dist: 190, time: 0.24, iframes: 0.34, cooldown: 2.8, charges: 1 },
});
