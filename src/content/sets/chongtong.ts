import { P, SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';

const NAME = { ko: '총통' };
const CARDS = ['jeoseungmyeongbu', 'byeorangnom', 'dokbuljanggun'];
/** 새 대장 · 우두머리를 찾는 간격 */
const LOOK = 0.2;
/** 최대 체력의 몫 */
const SHARE = 0.12;
/** 하늘에서 내리꽂는 빛줄기의 길이 */
const BEAM = 320;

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

/** 지금 맞을 수 있는 대장닭 · 우두머리인가. 우두머리는 등장 연출과 무적(단계 전환 · 쓰러지는 연출)이 끝난 뒤에 */
function ready(e: Enemy): boolean {
  if (e.dead || e.spawnT > 0) return false;
  if (e.boss !== null) return !e.boss.invuln && e.boss.introT <= 0;
  return e.leader;
}

/**
 * 총통 (cards.md §14). 저승 명부 · 벼락 맞을 놈 · 독불장군. 대장닭은 나타나자마자 하늘에서 한 대 맞고 시작한다:
 * 대장닭과 우두머리에게 최대 체력의 12% 벼락 피해(그대로). 자리를 물려받아 새로 선 대장닭도 마찬가지다.
 * 0.2초마다 훑어 닭마다 (물려받은 횟수 + 1)을 적어 두고, 그 수가 바뀐 대장만 친다. 우두머리는 물려받지 않으니 한 번만 맞는다.
 * 우두머리가 등장 연출이나 단계 전환으로 무적인 동안은 기다렸다가 맞을 수 있게 되는 순간 친다(그 몫을 버리지 않는다).
 */
export default defineSet({
  id: 'chongtong',
  name: NAME,
  desc: { ko: '대장닭은 나타나자마자 한 대 맞고 시작한다.' },
  detail: [{ ko: '대장닭과 우두머리 최대 체력의 12%' }, { ko: '새로 선 대장닭도 마찬가지다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
      if (!ctx.every('c', LOOK)) return;
      const m = ctx.mem as { seen?: Record<number, number> };
      const seen = (m.seen ??= {});
      const due: Enemy[] = [];
      for (const e of ctx.world.enemies) {
        if (!ready(e) || seen[e.id] === e.promotions + 1) continue;
        seen[e.id] = e.promotions + 1;
        due.push(e);
      }
      // 치는 동안 쓰러진 대장의 무리가 자리를 물려받아도 목록이 흔들리지 않게 다 모은 뒤에 친다
      for (const e of due) {
        ctx.fx('beam', e.x, e.y, { a: -Math.PI / 2, s: BEAM, c: P.violet });
        ctx.fx('sfx', e.x, e.y, { str: 'chain' });
        ctx.hit(e, { damage: e.maxHp * SHARE, element: 'shock', raw: true });
      }
    },
  },
});
