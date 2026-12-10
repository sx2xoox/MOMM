import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';

const STENCH_RADIUS = 150;
const KEEN_WINDOW = 2;

/** 족제비. 밤손님의 기본형: 빠르고, 회피가 두 번이다. */
export default defineCharacter({
  id: 'jokjebi',
  name: { ko: '족제비' },
  epithet: { ko: '닭장 단골' },
  blurb: [{ ko: '닭장 가는 길은 눈 감고도 안다.' }, { ko: '빠르고, 두 번 연달아 피한다.' }],
  rig: 'jokjebi',
  base: { maxHp: 100, moveSpeed: 200 },
  weapon: 'saechong',
  startSkill: 'jwibulnori',
  passive: {
    name: { ko: '단골 솜씨' },
    desc: { ko: '회피 뒤 첫 발이 꿰뚫는다.' },
    detail: [{ ko: '회피 뒤 2초 안에 쏜 첫 발' }, { ko: '피해 +50% · 닭 둘을 더 꿰뚫는다' }],
    hooks: {
      onDash(ctx) {
        ctx.mem.keenUntil = ctx.time + KEEN_WINDOW;
      },
      modifyShot(ctx, spec) {
        const until = ctx.mem.keenUntil as number | undefined;
        if (until === undefined || spec.source?.kind !== 'weapon') return;
        ctx.mem.keenUntil = undefined;
        if (ctx.time > until) return;
        spec.damage *= 1.5;
        spec.pierce = (spec.pierce ?? 0) + 2;
      },
    },
  },
  active: {
    name: { ko: '구린내' },
    desc: { ko: '둘레의 닭을 밀치고 기절시킨다.' },
    detail: [{ ko: '반지름 150 · 기절 1.2초' }, { ko: '재사용 14초' }],
    cooldown: 14,
    icon: { motif: 'jokjebi', tint: P.venom },
    cast(ctx) {
      const pl = ctx.player;
      const r = STENCH_RADIUS * ctx.stat('area');
      ctx.hitCircle(pl.x, pl.y, r, {
        damage: 6,
        element: 'poison',
        knockback: 460,
        status: [{ id: 'stun', power: 1, duration: 1.2 }],
      });
      ctx.zone({
        x: pl.x,
        y: pl.y,
        shape: { kind: 'circle', r: STENCH_RADIUS },
        visual: 'poison',
        color: P.venom,
        duration: 1.6,
        damage: 0,
        slow: 0.35,
      });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.venom });
    },
  },
  dash: { dist: 132, time: 0.18, iframes: 0.26, cooldown: 1.6, charges: 2 },
});
