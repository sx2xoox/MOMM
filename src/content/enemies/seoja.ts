import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';
import { free } from './_flock';

/** 대장이 된 서자의 걸음 배율(70 → 95) · 부채 셋을 다 쏘는 동안 서 있는 시간 · 쏘고 나서 숨 돌리는 시간 */
const BOLD = 1.35;
const VOLLEY = 0.56;
const REST = 0.4;

/**
 * 한풀이. 대장이 아니면 마지못해 깃 한 발. 대장이면 깃 다섯 발 부채를 0.28초 간격으로 셋,
 * 조금씩 돌려 가며 훑고, 다 쏠 때까지 서 있는다.
 */
function* grudge(e: Enemy, ctx: EnemyCtx): Script {
  if (!e.leader) {
    ctx.pattern(e, { shape: 'aimed', proj: 'eb.feather', count: 1, speed: 300, damage: 7 });
    return;
  }
  ctx.pattern(e, { shape: 'aimed', proj: 'eb.feather', count: 5, spread: 0.7, speed: 320, damage: 9, repeat: 3, interval: 0.28, rotate: 0.12 });
  yield VOLLEY;
}

/**
 * 서자. 무리 뒤에서 거리를 재며 가끔 깃 한 발을 쏜다. 대장 자리를 물려받으면(엔진이 체력 ×1.5 와 수식어를 준다)
 * 표적에게 곧장 걸어오고 탄막을 편다. 뒤에 선 약한 닭이라 잡아 두느냐 마느냐가 판단이다.
 * 쏘고 난 뒤 0.4초(recover)는 엔진에 맡겨 선 채로 둔다. e.data: sj_rest 숨 돌리기가 끝나는 때.
 */
export default defineEnemy({
  id: 'seoja',
  name: { ko: '서자' },
  blurb: { ko: '대장을 대장이라 부르지 못한다. 아직은.' },
  lore: [{ ko: '무리 뒤쪽에서 조용히 걷는다.' }, { ko: '차례가 오면 걸음부터 달라진다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 32,
    palette: { body: P.henGrey, tail: P.henBlack },
    comb: 'single',
    tail: 'sickle',
    eye: 'dot',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'scarf', color: P.ash }],
    gait: 0.5,
  },
  hp: 34,
  speed: 70,
  radius: 14,
  mass: 1,
  touch: 8,
  xp: 3,
  move: { kind: 'keepRange', min: 200, max: 320 },
  attacks: [{ kind: 'script', cooldown: 3.4, warmup: 1.5, range: [0, 480], windup: 0.6, recover: REST, run: grudge }],
  onTick(e, ctx) {
    if (e.anim === 'attack') e.data.sj_rest = ctx.time + REST;
    if (!e.leader || !free(e) || ctx.time < (e.data.sj_rest ?? 0)) return;
    const t = ctx.target(e);
    if (t === null) return;
    ctx.moveToward(e, t.x, t.y, BOLD);
    ctx.setAnim(e, 'walk');
  },
});
