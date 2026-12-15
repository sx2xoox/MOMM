/**
 * 월드 상태의 지문. 같은 씨앗과 같은 조작이면 틱마다 같은 값이 나와야 한다(결정성 검사, 함께하기 어긋남 탐지).
 * 부동소수는 비트 그대로 섞는다 — 반올림 없이 완전히 같아야 같은 값이다.
 */
import type { World } from './world';

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);

let h = 0;

function mixInt(v: number): void {
  h ^= v | 0;
  h = Math.imul(h, 0x01000193);
  h ^= h >>> 15;
}

function mix(v: number): void {
  f64[0] = v;
  mixInt(u32[0]);
  mixInt(u32[1]);
}

export function worldHash(w: World): number {
  h = 0x811c9dc5 | 0;
  mixInt(w.tick);
  mix(w.time);
  for (const s of w.rng.getState()) mixInt(s);
  for (const p of w.players) {
    mixInt(p.slot);
    mix(p.x);
    mix(p.y);
    mix(p.vx);
    mix(p.vy);
    mix(p.hp);
    mix(p.shield);
    mix(p.iframes);
    mixInt(p.coins);
    mixInt(p.kills);
    mix(p.damageDealt);
    mix(p.damageTaken);
    mixInt(p.dashCharges);
    mix(p.weapon.cd);
    mixInt(p.downed ? 1 : 0);
    for (const s of p.rng.getState()) mixInt(s);
  }
  mixInt(w.enemies.length);
  for (const e of w.enemies) {
    mixInt(e.id);
    mix(e.x);
    mix(e.y);
    mix(e.hp);
    mix(e.crow);
    mixInt(e.afflicted);
    mixInt(e.state);
    mixInt(e.leader ? 1 : 0);
  }
  mixInt(w.projectiles.length);
  for (const p of w.projectiles) {
    mixInt(p.id);
    mix(p.x);
    mix(p.y);
    mix(p.life);
  }
  mixInt(w.zones.length);
  for (const z of w.zones) {
    mixInt(z.id);
    mix(z.x);
    mix(z.y);
    mix(z.age);
  }
  mixInt(w.pickups.length);
  for (const p of w.pickups) {
    mixInt(p.id);
    mix(p.x);
    mix(p.y);
    mix(p.value);
  }
  mixInt(w.allies.length);
  for (const a of w.allies) {
    mix(a.x);
    mix(a.y);
    mix(a.hp);
  }
  const c = w.combat;
  mix(c.progress);
  mix(c.count);
  mix(c.dawn);
  mixInt(c.cleared ? 1 : 0);
  return h >>> 0;
}
