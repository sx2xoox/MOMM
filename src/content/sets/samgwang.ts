import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx, Zone } from '@/sim/types';
import { lv } from '../cards/_lib';
import { stood } from './_ireum';

const NAME = { ko: '삼광' };
const CARDS = ['gongsanmyeongwol', 'bigwang', 'bulssidanji'];
/** 새 새벽 빛을 찾는 간격 */
const LOOK = 0.1;
/** 달빛이 닿는 넓이(싸움터) · 피해 · 기절 */
const SWEEP = 900;
const BLAST = 150;
const STUN = 1;

interface Mem {
  /** 이미 본 새벽 빛 장판 id (아직 살아 있는 것만 남긴다) */
  seen?: number[];
  /** 싸움터를 덮는 거짓 새벽(울음 끊기 길목의 새벽 게이지가 찬 순간)이 막 왔다 */
  broke?: boolean;
}

/**
 * 다 운 울음이 퍼뜨리는 거짓 새벽 고리인가 (enemies.ts crowRelease: 닭 쪽 · 'dawn' · 고리 · P.dawn).
 * 우두머리가 공격으로 까는 새벽 빛(첫닭의 볕 띠와 날 밝는 줄 · 어미의 볕살, 더운 P.dawnHot 의 줄 · 네모)은 울음이 아니다.
 * 그것까지 세면 볕살 한 번에 장판 여럿이 깔려, 어미 싸움 피해의 거의 전부를 이 족보가 넣었다.
 */
function falseDawn(z: Zone): boolean {
  return z.team === 1 && z.visual === 'dawn' && z.shape.kind === 'ring' && z.color === P.dawn;
}

/** 새벽 빛이 달빛으로 뒤집힌다: 그 자리를 중심으로 싸움터의 닭이 맞고 1초 멎는다 */
function turn(ctx: PlayerCtx, x: number, y: number): void {
  ctx.fx('flash', x, y, { c: P.moon, s: 0.4 });
  ctx.fx('ring', x, y, { s: SWEEP, c: P.moon });
  ctx.fx('sfx', x, y, { str: 'jing' });
  ctx.hitCircle(x, y, SWEEP, { damage: lv(ctx, BLAST), element: 'moon', status: [{ id: 'stun', power: 1, duration: STUN }] });
}

/**
 * 삼광 (cards.md §14). 공산명월 · 비광 · 불씨 단지. 거짓 새벽이 나 대신 닭을 태운다.
 *  - 새벽 빛(다 운 울음이 퍼뜨리는 고리 · 새벽 게이지가 차서 싸움터를 덮는 새벽)에 피해를 받지 않는다(modifyHurt 의 kind 'dawn').
 *  - 새 거짓 새벽 고리(falseDawn)가 보일 때마다 그 자리에서, 싸움터를 덮는 새벽이 올 때마다 내 자리에서
 *    둘레 900 의 닭에게 lv(150) 달 피해와 기절 1초.
 * 싸움터를 덮는 새벽은 게이지가 1 에 닿는 그 틱에 0 으로 돌아가서 게이지를 지켜봐서는 잡히지 않는다.
 * 그 새벽은 이 기기의 밤손님 모두를 kind 'dawn' · 때린 닭 없음(-1)으로 치므로 modifyHurt 에서 그 순간을 적어 둔다.
 * 닭의 빛(더운 색)이 달빛(찬 색)으로 뒤집히는 순간이 보이도록 달빛 번쩍임과 고리를 함께 낸다.
 */
export default defineSet({
  id: 'samgwang',
  name: NAME,
  desc: { ko: '거짓 새벽이 나 대신 닭을 태운다.' },
  detail: [{ ko: '새벽 빛에 피해를 받지 않는다' }, { ko: '빛이 퍼질 때 싸움터의 닭이 피해 150' }, { ko: '맞은 닭은 1초 기절한다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx, NAME.ko, CARDS);
      if (!ctx.every('d', LOOK)) return;
      const m = ctx.mem as Mem;
      if (m.broke === true) {
        m.broke = false;
        turn(ctx, ctx.player.x, ctx.player.y);
      }
      const was = m.seen ?? [];
      const now: number[] = [];
      const fresh: Array<{ x: number; y: number }> = [];
      for (const z of ctx.world.zones) {
        if (z.dead || !falseDawn(z)) continue;
        now.push(z.id);
        if (was.indexOf(z.id) < 0) fresh.push({ x: z.x, y: z.y });
      }
      m.seen = now;
      // 치는 동안 쓰러진 닭이 장판을 더 깔아도 목록이 흔들리지 않게 다 모은 뒤에 친다
      for (const f of fresh) turn(ctx, f.x, f.y);
    },
    modifyHurt(ctx, damage, attackerId, kind) {
      if (kind !== 'dawn') return damage;
      if (attackerId < 0) (ctx.mem as Mem).broke = true;
      return 0;
    },
  },
});
