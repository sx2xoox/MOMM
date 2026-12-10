import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';

const CURL_RADIUS = 110;

/** 고슴도치. 느리고 회피가 한 번뿐이지만, 맞을수록 단단해진다. 방아닭 100마리를 잡으면 풀린다. */
export default defineCharacter({
  id: 'guide-gosumdochi',
  name: { ko: '고슴도치' },
  epithet: { ko: '가시 돋친 것' },
  blurb: [{ ko: '느리지만 웬만해서는 물러서지 않는다.' }, { ko: '맞을수록 단단해진다.' }],
  rig: 'gosumdochi',
  base: { maxHp: 120, moveSpeed: 175 },
  weapon: 'guide-dolpalmae',
  unlock: 'guide-ach.bangadak',
  passive: {
    name: { ko: '바늘방석' },
    desc: { ko: '맞으면 잠깐 단단해진다.' },
    detail: [{ ko: '때린 닭에게 가시 피해 4' }, { ko: '맞은 뒤 2초 동안 받는 피해 -3' }],
    mods: [{ stat: 'thorns', add: 4 }],
    hooks: {
      onHurt(ctx) {
        // 같은 key 로 다시 걸면 시간이 새로 잡힌다
        ctx.buff('curl', [{ stat: 'armor', add: 3 }], 2);
      },
    },
  },
  active: {
    name: { ko: '몸 말기' },
    desc: { ko: '몸을 말아 둘레의 닭을 밀어낸다.' },
    detail: [{ ko: '반지름 110 · 피해 10' }, { ko: '1초 동안 맞지 않는다 · 재사용 10초' }],
    cooldown: 10,
    icon: { motif: 'thornvine', tint: P.celadon },
    cast(ctx) {
      const pl = ctx.player;
      const r = CURL_RADIUS * ctx.stat('area');
      ctx.addIframes(1);
      ctx.hitCircle(pl.x, pl.y, r, { damage: 10, knockback: 420 });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.celadon });
    },
  },
  dash: { dist: 110, time: 0.2, iframes: 0.24, cooldown: 1.8, charges: 1 },
});
