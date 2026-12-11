import { P } from '@/render/palette';
import { defineCharacter } from '@/sim/registry';
import { aimAt, lv } from '../weapons/_lib';

/** 덫이 남는 시간(초). range 스탯이 곱해진다 */
const TRAP_LIFE = 20;
/** 허수아비가 서는 거리와 서 있는 시간 */
const POST_MIN = 40;
const POST_MAX = 300;
const POST_LIFE = 8;

/** 너구리. 싸움은 덫과 허수아비에게 맡기고 뒤에서 등잔을 던진다. 회피한 자리마다 덫이 남는다. */
export default defineCharacter({
  id: 'neoguri',
  name: { ko: '너구리' },
  epithet: { ko: '덫 놓는 것' },
  blurb: [{ ko: '싸움은 덫과 동무들이 한다.' }, { ko: '저는 뒤에서 등잔을 든다.' }],
  rig: 'neoguri',
  base: { maxHp: 95, moveSpeed: 188 },
  weapon: 'deungjan',
  altWeapons: ['horibyeong', 'kkwaenggwari', 'dambaetdae'],
  titles: [{ ko: '덫 아홉 개' }, { ko: '능청 백 단' }, { ko: '덫이 덫을 놓는다' }],
  startSkill: 'paengichigi',
  unlock: 'ach.samgyeong',
  passive: {
    name: { ko: '덫 놓기' },
    desc: { ko: '회피한 자리에 덫이 남는다.' },
    detail: [{ ko: '밟은 닭은 피해 18과 기절 1.2초' }, { ko: '덫은 셋까지, 20초 동안 남는다' }, { ko: '걸린 닭은 4초 동안 더 아프게 맞는다' }],
    hooks: {
      onDash(ctx) {
        // onDash 는 떠나기 전에 불린다: 떠난 자리에 놓인다. 넷째 덫부터 가장 오래된 것을 덫이 스스로 거둔다(p-trap)
        const pl = ctx.player;
        ctx.shoot({
          proj: 'p.trap',
          x: pl.x,
          y: pl.y,
          angle: 0,
          speed: 0,
          damage: lv(ctx, 18),
          element: 'phys',
          life: TRAP_LIFE,
          status: [
            { id: 'stun', power: 1, duration: 1.2 },
            { id: 'curse', power: 0.15, duration: 4 },
          ],
        });
        ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
      },
    },
  },
  active: {
    name: { ko: '허수아비' },
    desc: { ko: '허수아비를 세운다. 닭이 그쪽을 쫀다.' },
    detail: [{ ko: '8초 동안 둘레 260의 닭을 끈다' }, { ko: '쓰러지거나 때가 되면 터진다. 피해 40' }, { ko: '재사용 15초' }],
    cooldown: 15,
    icon: { motif: 'jangseung', tint: P.celadon },
    cast(ctx) {
      // 터지는 일은 허수아비의 두뇌가 한다(allies/heosuabi)
      const pt = aimAt(ctx, POST_MIN, POST_MAX);
      ctx.summon('heosuabi', pt.x, pt.y, POST_LIFE);
      ctx.fx('dust', pt.x, pt.y, { s: 1 });
      ctx.fx('sfx', pt.x, pt.y, { str: 'bak' });
    },
  },
  dash: { dist: 120, time: 0.2, iframes: 0.26, cooldown: 2.2, charges: 2 },
});
