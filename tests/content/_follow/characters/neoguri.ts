import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';

const PUFF_R = 120;

/** 너구리. 시험 세상에 세우는 밤손님. 화승총을 들고, 연기를 피워 닭을 밀어낸다. */
export default defineCharacter({
  id: 'follow-neoguri',
  name: { ko: '너구리' },
  epithet: { ko: '굴뚝 단골' },
  blurb: [{ ko: '남의 굴뚝에 연기를 피우는 버릇이 있다.' }, { ko: '닭장 냄새를 잘 맡는다.' }],
  rig: 'neoguri',
  base: { maxHp: 100, moveSpeed: 185 },
  weapon: 'follow-hwaseung',
  passive: {
    name: { ko: '너구리 굴' },
    desc: { ko: '줍는 범위가 넓다.' },
    detail: [{ ko: '줍는 범위 +30' }],
    mods: [{ stat: 'pickupRadius', add: 30 }],
  },
  active: {
    name: { ko: '연기 피우기' },
    desc: { ko: '연기를 피워 둘레의 닭을 밀어낸다.' },
    detail: [{ ko: '반지름 120 · 피해 8 · 재사용 12초' }],
    cooldown: 12,
    icon: { motif: 'neoguri', tint: P.celadon },
    cast(ctx) {
      const pl = ctx.player;
      const r = PUFF_R * ctx.stat('area');
      ctx.hitCircle(pl.x, pl.y, r, { damage: 8, knockback: 360 });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.celadon });
    },
  },
  dash: { dist: 120, time: 0.18, iframes: 0.22, cooldown: 1.4, charges: 2 },
});
