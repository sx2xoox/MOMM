import { P } from '@/render/palette';
import { defineAlly } from '@/sim/registry';
import { ar, lv } from '../weapons/_lib';

/** 허수아비의 몸(닭의 몸과 탄을 받아 낸다) */
const BODY = 60;
/** 이 아래로 닳으면 터진다 */
const FALL = 12;
/**
 * 엔진은 체력이 0 이하가 된 아군을 두뇌보다 먼저 걷는다. 큰 한 방에 12 위에서 0 아래로 떨어지면 터지지 못한다.
 * 그래서 몸을 이만큼 덧대어 세고, 두뇌는 덧댄 위에서 BODY 를 잰다. 덧댄 몫은 맞는 데도 그림에도 드러나지 않는다.
 */
const PAD = 100_000;
const BLAST_R = 120;

/**
 * 허수아비(너구리의 고유 재주). 움직이지 않는다. 둘레 260 의 닭이 이것을 쫀다.
 * 체력이 12 아래로 닳거나 수명이 다하기 직전에 한 번 터진다. 쓰러짐을 알려 주는 훅이 없어서 스스로 터진다.
 */
export default defineAlly({
  id: 'heosuabi',
  name: { ko: '허수아비' },
  rig: 'heosuabi',
  radius: 16,
  life: 8,
  hp: BODY + PAD,
  taunt: true,
  brain(ally, ctx) {
    const left = ally.hp - PAD;
    // 닭에 쪼이면 떤다
    if (left < (ally.data.h ?? BODY)) {
      ally.anim = 'attack';
      ally.animT = 0;
    }
    ally.data.h = left;
    if (ally.life >= 0.05 && left >= FALL) return;
    const r = ar(ctx, BLAST_R);
    ctx.hitCircle(ally.x, ally.y, r, { damage: lv(ctx, 40), element: 'fire', knockback: 300 });
    ctx.fx('explode', ally.x, ally.y, { s: r, c: P.wisp });
    ctx.fx('feathers', ally.x, ally.y, { n: 10 });
    ctx.fx('sfx', ally.x, ally.y, { str: 'explode' });
    ally.life = 0;
  },
});
