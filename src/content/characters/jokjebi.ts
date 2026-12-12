import { P } from '@/render/palette';
import { Projectiles, defineCharacter } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { ar, lv } from '../cards/_lib';

const STENCH_RADIUS = 150;
/** 회피 뒤 이만큼 안에 쏜 첫 발이 단골 솜씨를 받는다 */
const KEEN_WINDOW = 2;
/** 던지는 연장: 쏜 뒤 이만큼 안에 처음 닿는 타격이 "첫 발"이다(떨어질 때까지 기다린다) */
const ARM_WINDOW = 1.5;
/** 처음 닿은 타격에서 이만큼 안의 연장 타격이 한 발로 친다(딱총의 한 방, 북의 한 번) */
const HIT_WINDOW = 0.15;
const KEEN_MUL = 1.5;
const KEEN_PIERCE = 2;

interface Mem {
  /** 단골 솜씨가 걸린 때까지 (회피 뒤 2초) */
  keen?: number;
  /** 회피할 때의 연장 발 수. 이 수가 바뀐 뒤에야 "쏘는 중"이다 */
  shots?: number;
  /** 이번 발에 탄이 피해를 싣고 나갔다(탄이 덤을 들고 간다) */
  baked?: boolean;
  /** 던진 탄이 떨어질 때까지 기다리는 창 */
  arm?: number;
  /** 지금 여는 "첫 발" 창 */
  win?: number;
}

/** 단골 솜씨가 걸려 있고, 회피 뒤 처음 쏘는 바로 그 순간이다(연장의 fire 안, onFire 전) */
function firing(ctx: PlayerCtx, m: Mem): boolean {
  return (m.keen ?? 0) > ctx.time && ctx.player.weapon.shots !== m.shots;
}

/**
 * 족제비. 밤손님의 기본형: 빠르고, 회피가 두 번이다. 회피가 곧 장전이다.
 * 단골 솜씨: 회피 뒤 2초 안의 첫 발이 꿰뚫기 +2 · 피해 +50%.
 *  - 피해를 싣고 나가는 탄(새총 · 딱총 · 엽전 …)은 쏠 때 그 탄에 덤을 싣는다. 꿰뚫고 퍼지는 알까지 한 발이다.
 *    같은 닭을 거듭 치는 탄(rehit: 여우구슬 · 반딧불 · 낫)은 빼고, 처음 닿는 타격에 창을 연다.
 *  - 탄 없이 바로 치는 연장(북 · 방울 …)은 그 틱의 타격에, 던지는 연장(먹물통 · 등잔 …)은 떨어져 처음 닿는 타격에
 *    0.15초 창을 연다(arsenal §2 의 "회피 직후의 첫 발").
 *  - 쏘기 전의 연장 타격(먹물 웅덩이가 도는 피해, 탄이 낳은 작은 탄)은 첫 발을 가져가지 않는다.
 *    엔진은 연장을 쏘기 직전에 발 수를 하나 올리고 쏜 뒤에 onFire 를 부른다. 회피 때 적어 둔 발 수와 다르면 지금 쏘는 중이다.
 */
export default defineCharacter({
  id: 'jokjebi',
  name: { ko: '족제비' },
  epithet: { ko: '닭장 단골' },
  blurb: [{ ko: '닭장 가는 길은 눈 감고도 안다.' }, { ko: '빠르고, 두 번 연달아 피한다.' }],
  rig: 'jokjebi',
  base: { maxHp: 100, moveSpeed: 200 },
  weapon: 'saechong',
  altWeapons: ['dadeumi', 'yeopjeon', 'ttakchong'],
  titles: [{ ko: '단골의 단골' }, { ko: '닭장 주인 행세' }, { ko: '닭장이 먼저 안다' }],
  startSkill: 'jwibulnori',
  passive: {
    name: { ko: '단골 솜씨' },
    desc: { ko: '회피 뒤 첫 발이 꿰뚫는다.' },
    detail: [{ ko: '회피 뒤 2초 안의 첫 발' }, { ko: '피해 +50% · 꿰뚫기 +2' }],
    hooks: {
      onDash(ctx) {
        const m = ctx.mem as Mem;
        m.keen = ctx.time + KEEN_WINDOW;
        m.shots = ctx.player.weapon.shots;
      },
      modifyShot(ctx, spec) {
        const m = ctx.mem as Mem;
        if (spec.source?.kind !== 'weapon' || !firing(ctx, m)) return;
        spec.pierce = (spec.pierce ?? 0) + KEEN_PIERCE;
        // 던지는 탄은 쏠 때 피해가 0 이다: 떨어진 자리의 타격이 덤을 받는다(onFire 의 arm).
        // 같은 닭을 거듭 치며 오래 사는 탄(여우구슬 · 반딧불 · 낫)도 굳히지 않는다: 덤이 탄이 사는 내내 붙으니 처음 닿는 창만 연다
        if (spec.damage > 0 && Projectiles.find(spec.proj)?.rehit === undefined) {
          spec.damage *= KEEN_MUL;
          m.baked = true;
        }
      },
      onFire(ctx) {
        const m = ctx.mem as Mem;
        if ((m.keen ?? 0) > ctx.time) {
          if (m.baked !== true) m.arm = ctx.time + ARM_WINDOW;
          m.keen = 0;
        }
        m.baked = false;
      },
      modifyHit(ctx, spec) {
        if (spec.source?.kind !== 'weapon') return;
        const m = ctx.mem as Mem;
        const now = ctx.time;
        if (firing(ctx, m) && m.baked !== true) {
          // 탄 없이 바로 치는 연장: 쏘는 그 틱의 타격이 첫 발이다. 이번 발의 탄이 덤을 들고 갔으면 두 번 주지 않는다
          m.win = now + HIT_WINDOW;
          m.keen = 0;
        } else if ((m.arm ?? 0) > now) {
          m.win = now + HIT_WINDOW;
          m.arm = 0;
        }
        if ((m.win ?? 0) > now) spec.damage *= KEEN_MUL;
      },
    },
  },
  active: {
    name: { ko: '구린내' },
    desc: { ko: '둘레의 닭을 밀치고 기절시킨다.' },
    detail: [{ ko: '둘레 150 · 기절 1.2초' }, { ko: '독 구름이 1.6초 남는다' }, { ko: '재사용 14초' }],
    cooldown: 14,
    icon: { motif: 'gust', variant: 1, tint: P.venom },
    cast(ctx) {
      const pl = ctx.player;
      const r = ar(ctx, STENCH_RADIUS);
      ctx.hitCircle(pl.x, pl.y, r, {
        damage: lv(ctx, 6),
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
        tick: 0.4,
        damage: lv(ctx, 2),
        element: 'poison',
        slow: 0.35,
      });
      ctx.fx('ring', pl.x, pl.y, { s: r, c: P.venom });
      // 연기 연출(smoke)은 없다: 독빛 먼지가 구름의 첫 숨을 대신한다
      ctx.fx('dust', pl.x, pl.y, { s: 2.5, c: P.venom });
    },
  },
  dash: { dist: 132, time: 0.18, iframes: 0.26, cooldown: 1.6, charges: 2 },
});
