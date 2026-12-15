import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx } from '@/sim/types';
import { flockWatch, free } from './_flock';

/** 대장에게서 떨어져 서는 거리 · 표적이 이만큼 들어오면 제 몸을 지킨다 · 줄 서러 가는 빠르기 배율 · 다 왔다고 칠 거리 */
const SLOT = 60;
const GUARD = 150;
const HURRY = 1.2;
const THERE = 6;
/** 학동마다 설 자리의 각. 황금각을 곱해 여럿이 서도 한쪽에 몰리지 않는다 */
const GOLDEN = 2.399963;

/** 줄을 설 대장: 0.2초마다 본 대장이 제가 아닌 산 닭이면 그 닭 */
function lineHead(e: Enemy, ctx: EnemyCtx): Enemy | null {
  const news = flockWatch(e, ctx);
  if (e.flockId < 0 || news === 'none' || news === 'lost') return null;
  const id = e.data.fw_lid;
  if (id === undefined || id < 0 || id === e.id) return null;
  const l = ctx.world.getEnemy(id);
  return l !== null && !l.dead ? l : null;
}

/**
 * 학동. 대장이 서 있으면 대장 둘레 제자리(60 떨어진 점, 각은 제 번호로 정한다)에 가서 선다.
 * 표적이 150 안에 들어오면 그때만 덤빈다. 대장이 없으면 떼로 몰려든다.
 * 그래서 양반닭 무리의 학동은 양반닭 곁에 쌓여 있다가 헛기침에 날아온다.
 */
export default defineEnemy({
  id: 'hakdong',
  name: { ko: '학동' },
  blurb: { ko: '대장 뒤에 줄을 선다. 배운 대로만 한다.' },
  lore: [{ ko: '대장이 가는 데까지만 간다.' }, { ko: '대장이 없어지면 줄도 없어진다.' }],
  tier: 'fodder',
  look: {
    body: 'chick',
    size: 17,
    palette: { body: P.henWhite },
    comb: 'none',
    tail: 'none',
    eye: 'dot',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'bandana', color: P.henBlack }],
    gait: 1,
  },
  hp: 11,
  speed: 100,
  radius: 8,
  mass: 0.4,
  touch: 6,
  xp: 1,
  move: { kind: 'swarm', jitter: 0.15 },
  noLeader: true,
  onTick(e, ctx) {
    const l = lineHead(e, ctx);
    if (l === null || !free(e)) return;
    if (ctx.distToTarget(e) < GUARD) return;
    const a = e.id * GOLDEN;
    const x = l.x + Math.cos(a) * SLOT;
    const y = l.y + Math.sin(a) * SLOT;
    if (Math.hypot(x - e.x, y - e.y) <= THERE) {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
    } else {
      ctx.moveToward(e, x, y, HURRY);
      ctx.setAnim(e, 'walk');
    }
  },
});
