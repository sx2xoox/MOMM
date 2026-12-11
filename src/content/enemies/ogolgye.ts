import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free } from './_flock';

/** 밤손님이 이만큼 들어오면 깬다 · 이만큼 지나면 숨어 있지 않고 찾아온다 · 깬 뒤 걸음 배율(96 → 120) · 베고 나서 숨 돌리는 시간 */
const WAKE = 220;
const LURK = 10;
const HUNT = 1.25;
const REST = 0.5;

/**
 * 오골계. 숨어 있다가 밤손님이 220 안에 들어오거나 맞으면 깬다. 벨 채비는 늘 되어 있어
 * 220 안에 들어서는 순간 선 채로 전조(0.5초)에 들어가 벤다. 깬 뒤에는 120 으로 끝까지 쫓는다.
 * 숨은 닭을 찾아다니게 두지 않으려고 나온 지 10초가 지났거나 대장을 잃었으면 스스로 깬다.
 * 걸음은 엔진의 매복(ambush) 대신 쫓기에 얹고, 깨기 전에만 세워 둔다. 엔진은 매복한 닭의 몸짓을 틱마다
 * idle 로 정하므로 onTick 이 걷게 하면 걷는 그림이 첫 장에 멈춘 채 미끄러진다. 깨는 조건은 매복과 같다.
 * 베고 난 뒤 0.5초(recover)는 엔진에 맡겨 선 채로 둔다. 그 틈에 받아칠 수 있어야 한다.
 * e.data: og_born 나온 때 · og_awake 깼는가(1) · og_rest 숨 돌리기가 끝나는 때.
 */
export default defineEnemy({
  id: 'ogolgye',
  name: { ko: '오골계' },
  blurb: { ko: '뼈까지 검다. 어두운 데 서 있으면 안 보인다.' },
  lore: [{ ko: '가까이 갈 때까지 꼼짝도 않는다.' }, { ko: '볏과 눈만 붉다. 그걸 보고 피하면 된다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 32,
    palette: { body: P.henBlack, shade: P.black, comb: P.cinnabar, eye: P.vermilion },
    comb: 'rose',
    wattle: true,
    tail: 'sickle',
    eye: 'glow',
    beak: 'hook',
    pattern: 'solid',
    extras: [{ kind: 'wingBlade', color: P.ash }],
    aura: { kind: 'shadow', color: P.inkSoft },
    gait: 0.8,
  },
  hp: 30,
  speed: 96,
  radius: 13,
  mass: 0.9,
  touch: 8,
  xp: 3,
  move: { kind: 'chase' },
  // 숨어 기다리는 닭이라 첫 베기를 미루지 않는다(warmup 0): 220 안에 들어서는 순간 곧바로 벤다
  attacks: [{ kind: 'charge', cooldown: 2.8, warmup: 0, range: [90, WAKE], windup: 0.5, speed: 640, dist: 250, damage: 14, recover: REST }],
  resist: { shadow: 0.5, moon: 1.3 },
  onSpawn(e, ctx) {
    e.data.og_born = ctx.time;
  },
  onHurt(e) {
    e.data.og_awake = 1;
  },
  onTick(e, ctx) {
    const d = e.data;
    if (d.og_born === undefined) d.og_born = ctx.time;
    if (d.og_awake !== 1 && (flockWatch(e, ctx) === 'lost' || ctx.time - d.og_born >= LURK || ctx.distToTarget(e) < WAKE)) d.og_awake = 1;
    if (e.anim === 'attack') d.og_rest = ctx.time + REST;
    if (!free(e) || ctx.time < (d.og_rest ?? 0)) return;
    if (d.og_awake !== 1) {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
      return;
    }
    const t = ctx.target(e);
    if (t !== null) ctx.moveToward(e, t.x, t.y, HUNT);
  },
});
