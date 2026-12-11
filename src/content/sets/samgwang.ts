import { P, SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { lv } from '../cards/_lib';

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
 * 족보가 선 것을 알린다(고도리와 같다). 세 패의 기운 색 고리가 세 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  CARDS.forEach((id, i) => {
    const suit = Cards.find(id)?.suit;
    if (suit !== undefined) ctx.fx('ring', pl.x, pl.y, { s: 120 + 70 * i, c: SUIT_COLOR[suit] });
  });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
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
 *  - 새 새벽 빛 고리(닭 쪽 장판, visual 'dawn')가 보일 때마다 그 자리에서, 싸움터를 덮는 새벽이 올 때마다 내 자리에서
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
      stood(ctx);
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
        if (z.dead || z.team !== 1 || z.visual !== 'dawn') continue;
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
