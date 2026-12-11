import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import { flockWatch, free } from './_flock';

/** 이만큼 지나면 숨어 있지 않고 찾아온다 · 깬 뒤 걸음 배율(96 → 120) */
const LURK = 10;
const HUNT = 1.25;

/**
 * 오골계. 매복한다: 밤손님이 220 안에 들어오거나 맞으면 엔진이 깨우고, 깨는 순간 선 채로 전조에 들어가 벤다.
 * 숨은 닭을 찾아다니게 두지 않으려고 나온 지 10초가 지났거나 대장을 잃었으면 스스로 깨어 쫓아온다.
 * 어두운 데서 깨는 닭이라 전조는 0.5초를 지킨다. 볏과 눈이 붉다.
 * e.data: og_born 나온 때 · og_awake 스스로 깼는가(1).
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
  move: { kind: 'ambush', wake: 220 },
  attacks: [{ kind: 'charge', cooldown: 2.8, range: [90, 220], windup: 0.5, speed: 640, dist: 250, damage: 14, recover: 0.5 }],
  resist: { shadow: 0.5, moon: 1.3 },
  onSpawn(e, ctx) {
    e.data.og_born = ctx.time;
  },
  onTick(e, ctx) {
    const d = e.data;
    if (d.og_born === undefined) d.og_born = ctx.time;
    if (flockWatch(e, ctx) === 'lost' || ctx.time - d.og_born >= LURK) d.og_awake = 1;
    if (d.og_awake !== 1 || !free(e)) return;
    const t = ctx.target(e);
    if (t === null) return;
    ctx.moveToward(e, t.x, t.y, HUNT);
    ctx.setAnim(e, 'walk');
  },
});
