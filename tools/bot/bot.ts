/**
 * 시험용 밤손님. 사람 대신 조작 한 틱 분량을 내놓는다.
 *
 * 하는 일: 가까운 위협에서 물러나며 거리를 재고(카이팅), 가장 가까운 닭을 겨누되
 * 대장닭과 우는 닭을 먼저 노리고, 쏘고(모으는 연장은 다 모이면 놓고), 탄이나 돌진이 곧 닿을 때 회피한다.
 * 화면이 아니라 WorldView 만 읽는다 — 사람이 볼 수 있는 것만 안다.
 * 난수를 쓰지 않으므로 같은 세계에는 늘 같은 조작이 나온다.
 *
 * care(0..1)는 눈썰미다. 1 이면 모든 탄·돌진·장판을 알아채고, 낮추면 그만큼을 못 보고 지나친다
 * (어느 것을 놓칠지는 그 탄·닭·장판의 번호로 정해진다 — 역시 난수는 없다).
 * 사람은 1 처럼 피하지 못하므로, 받은 피해를 가늠할 때는 0.5 쯤으로 돌려 본다.
 */
import type { InputFrame } from '@/input/types';
import type { Enemy, Player, WorldView, Zone } from '@/sim/types';

/** 닭과 두고 싶은 거리 */
const NEAR = 190;
const FAR = 330;
/** 이 안에 닭이 없으면 떨어진 것을 주우러 간다 */
const SAFE = 260;
const BULLET_SPEED_GUESS = 640;
/** 바짝 붙은 닭에게는 이만큼만 모아도 놓는다 */
const RUSH_CHARGE = 0.5;

const frames: InputFrame[] = [];

function frameOf(slot: number): InputFrame {
  let f = frames[slot];
  if (f === undefined) {
    f = frames[slot] = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
  }
  f.mx = 0;
  f.my = 0;
  f.fire = false;
  f.dash = false;
  f.skill = false;
  f.interact = false;
  return f;
}

/** 번호 id 의 위협을 알아챘는가. care 가 1 이면 늘 true */
function noticed(id: number, care: number): boolean {
  return care >= 1 || (Math.imul(id, 2654435761) >>> 0) % 1000 < care * 1000;
}

/** 대장닭·우는 닭을 먼저, 그다음 가까운 순 */
function pickTarget(w: WorldView, p: Player): Enemy | null {
  let best: Enemy | null = null;
  let bs = Infinity;
  const es = w.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.dead || e.spawnT > 0) continue;
    let score = Math.hypot(e.x - p.x, e.y - p.y);
    if (e.leader) score -= 140;
    if (e.crow > 0) score -= 520;
    if (score < bs) {
      bs = score;
      best = e;
    }
  }
  return best;
}

/** 장판 안(여유 margin 포함)에 있는가. 모양은 sim 의 판정과 같은 뜻으로 읽는다 */
function insideZone(z: Zone, x: number, y: number, margin: number): boolean {
  const s = z.shape;
  const dx = x - z.x;
  const dy = y - z.y;
  switch (s.kind) {
    case 'circle':
      return dx * dx + dy * dy <= (s.r + margin) * (s.r + margin);
    case 'ring': {
      const d = Math.hypot(dx, dy);
      return d - margin <= s.r && d + margin >= s.r - s.width;
    }
    case 'rect': {
      const c = Math.cos(z.angle);
      const sn = Math.sin(z.angle);
      return Math.abs(dx * c + dy * sn) <= s.w / 2 + margin && Math.abs(-dx * sn + dy * c) <= s.h / 2 + margin;
    }
    case 'cone': {
      const d = Math.hypot(dx, dy);
      if (d > s.r + margin) return false;
      if (d <= margin) return true;
      let off = Math.atan2(dy, dx) - z.angle;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      return Math.abs(off) <= s.arc / 2 + Math.asin(Math.min(1, margin / d));
    }
    case 'line': {
      const c = Math.cos(z.angle);
      const sn = Math.sin(z.angle);
      const along = dx * c + dy * sn;
      const across = -dx * sn + dy * c;
      return along >= -margin && along <= s.len + margin && Math.abs(across) <= s.width / 2 + margin;
    }
  }
}

/**
 * 이 자리(slot)의 밤손님이 이번 틱에 할 조작.
 * 돌려주는 객체는 자리마다 하나를 다시 쓴다 — World.step 에 바로 넘기고 쥐고 있지 말 것.
 */
export function botInput(world: WorldView, slot: number, care = 1): InputFrame {
  const out = frameOf(slot);
  const p = world.getPlayer(slot);
  if (p === null || !p.alive || p.downed) return out;

  const arena = world.arena;
  let mx = 0;
  let my = 0;
  let dash = false;
  let dashX = 0;
  let dashY = 0;

  // ── 겨누기 ──
  const target = world.combat.cleared ? null : pickTarget(world, p);
  let td = Infinity;
  if (target !== null) {
    td = Math.hypot(target.x - p.x, target.y - p.y);
    const lead = td / BULLET_SPEED_GUESS;
    const ax = target.x + target.vx * lead;
    const ay = target.y + target.vy * lead;
    out.aim = Math.atan2(ay - p.y, ax - p.x);
    out.aimDist = Math.max(40, td);
    out.fire = true;
    // 모으는 연장(활 따위)은 뗄 때 쏜다: 다 모이면 한 틱 놓는다. 닭이 바짝 붙었으면 반쯤 모였을 때 놓는다.
    // 연사 연장은 charge 가 늘 0 이라 여기에 걸리지 않는다
    const charge = p.weapon.charge;
    if (charge >= 1 || (charge >= RUSH_CHARGE && td - target.radius < NEAR * 0.6)) out.fire = false;
  }

  // ── 닭에게서 물러나기 ──
  let crowd = 0;
  let nearest = Infinity;
  const es = world.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.dead || e.spawnT > 0) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - e.radius;
    if (gap < nearest) nearest = gap;
    if (gap < NEAR) {
      const push = (NEAR - gap) / NEAR;
      mx += (dx / d) * push * 2.2;
      my += (dy / d) * push * 2.2;
      if (gap < 150) crowd++;
    }
    // 돌진: 빠르게, 나를 향해, 곧 닿는다
    const sp = Math.hypot(e.vx, e.vy);
    if (e.anim === 'attack' && sp > 240 && noticed(e.id + Math.floor(world.time), care)) {
      const t = (-(dx * e.vx) - dy * e.vy) / (sp * sp);
      if (t > 0 && t < 0.28) {
        const cx = e.x + e.vx * t - p.x;
        const cy = e.y + e.vy * t - p.y;
        if (Math.hypot(cx, cy) < e.radius + p.hurtRadius + 10) {
          dash = true;
          const side = e.vx * dy - e.vy * dx >= 0 ? 1 : -1;
          dashX = (-e.vy / sp) * side;
          dashY = (e.vx / sp) * side;
        }
      }
    }
  }

  // ── 표적과의 거리 재기 ──
  if (target !== null) {
    const dx = (target.x - p.x) / (td || 1);
    const dy = (target.y - p.y) / (td || 1);
    const gap = td - target.radius;
    if (gap > FAR) {
      mx += dx * 1.2;
      my += dy * 1.2;
    } else if (gap > NEAR) {
      // 사거리 안: 옆으로 돈다. 방향은 몇 초마다 바꾼다
      const dir = Math.floor(world.time / 3) % 2 === 0 ? 1 : -1;
      mx += -dy * dir * 0.8;
      my += dx * dir * 0.8;
    }
  }

  // ── 닭의 탄 ──
  const ps = world.projectiles;
  for (let i = 0; i < ps.length; i++) {
    const b = ps[i];
    if (b.dead || b.team !== 1 || b.z > 0 || !noticed(b.id, care)) continue;
    const rx = p.x - b.x;
    const ry = p.y - b.y;
    if (rx * rx + ry * ry > 240 * 240) continue;
    const sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 < 1) continue;
    const t = (rx * b.vx + ry * b.vy) / sp2;
    if (t < 0 || t > 0.7) continue;
    const cx = b.x + b.vx * t - p.x;
    const cy = b.y + b.vy * t - p.y;
    const miss = Math.hypot(cx, cy);
    const reach = b.radius + p.hurtRadius;
    if (miss > reach + 26) continue;
    // 탄의 길에서 옆으로 비킨다
    const sp = Math.sqrt(sp2);
    const side = b.vx * ry - b.vy * rx >= 0 ? 1 : -1;
    const urgency = 1.6 * (1 - t / 0.7) + 0.6;
    mx += (-b.vy / sp) * side * urgency;
    my += (b.vx / sp) * side * urgency;
    if (t < 0.13 && miss < reach + 3) {
      dash = true;
      dashX = (-b.vy / sp) * side;
      dashY = (b.vx / sp) * side;
    }
  }

  // ── 닭의 장판 (전조 포함) ──
  const zs = world.zones;
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    if (z.dead || z.team !== 1 || !noticed(z.id, care)) continue;
    const s = z.shape;
    const dx = p.x - z.x;
    const dy = p.y - z.y;
    if (z.visual === 'dawn' && s.kind === 'ring') {
      // 퍼지는 거짓 새벽: 고리가 닿기 직전에 뚫고 지나간다
      const d = Math.hypot(dx, dy) || 1;
      const edge = d - s.r;
      if (edge > -s.width && edge < 46) {
        dash = true;
        dashX = -dx / d;
        dashY = -dy / d;
      }
      continue;
    }
    // 우는 닭의 자라는 고리는 위험 표시일 뿐이다 — 우는 닭을 잡는 쪽이 답이다
    if (z.visual === 'telegraph' && s.kind === 'ring') continue;
    if (!insideZone(z, p.x, p.y, p.radius + 14)) continue;
    let ox = dx;
    let oy = dy;
    if (s.kind === 'line' || s.kind === 'rect' || s.kind === 'cone') {
      // 축에서 옆으로 벗어난다
      const c = Math.cos(z.angle);
      const sn = Math.sin(z.angle);
      const across = -dx * sn + dy * c;
      const sgn = across >= 0 ? 1 : -1;
      ox = -sn * sgn;
      oy = c * sgn;
    }
    const ol = Math.hypot(ox, oy) || 1;
    mx += (ox / ol) * 3;
    my += (oy / ol) * 3;
    if (z.age < z.delay && z.delay - z.age < 0.16) {
      dash = true;
      dashX = ox / ol;
      dashY = oy / ol;
    }
  }

  // ── 떨어진 것 줍기, 쓰러진 동료 부축 ──
  if (nearest > SAFE) {
    let bx = 0;
    let by = 0;
    let bd = Infinity;
    const pk = world.pickups;
    for (let i = 0; i < pk.length; i++) {
      const k = pk[i];
      if (k.dead) continue;
      const d = (k.x - p.x) * (k.x - p.x) + (k.y - p.y) * (k.y - p.y);
      if (d < bd) {
        bd = d;
        bx = k.x;
        by = k.y;
      }
    }
    if (bd < 520 * 520 && bd > 1) {
      const d = Math.sqrt(bd);
      mx += ((bx - p.x) / d) * 0.9;
      my += ((by - p.y) / d) * 0.9;
    }
  }
  const mates = world.players;
  for (let i = 0; i < mates.length; i++) {
    const o = mates[i];
    if (o === p || !o.downed) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > 36) {
      mx += ((o.x - p.x) / d) * 1.4;
      my += ((o.y - p.y) / d) * 1.4;
    }
  }

  // ── 벽에 몰리지 않기 ──
  const hw = arena.w / 2;
  const hh = arena.h / 2;
  const edge = 110;
  if (p.x > hw - edge) mx -= ((p.x - (hw - edge)) / edge) * 2.4;
  if (p.x < -hw + edge) mx += ((-hw + edge - p.x) / edge) * 2.4;
  if (p.y > hh - edge) my -= ((p.y - (hh - edge)) / edge) * 2.4;
  if (p.y < -hh + edge) my += ((-hh + edge - p.y) / edge) * 2.4;

  // ── 소품에 걸리면 비스듬히 돌아간다 ──
  let ml = Math.hypot(mx, my);
  if (ml > 0.05) {
    mx /= ml;
    my /= ml;
    if (world.blocked(p.x + mx * 26, p.y + my * 26, p.radius)) {
      const c = 0.5;
      const s = 0.866;
      const lx = mx * c - my * s;
      const ly = mx * s + my * c;
      const rx = mx * c + my * s;
      const ry = -mx * s + my * c;
      if (!world.blocked(p.x + lx * 26, p.y + ly * 26, p.radius)) {
        mx = lx;
        my = ly;
      } else if (!world.blocked(p.x + rx * 26, p.y + ry * 26, p.radius)) {
        mx = rx;
        my = ry;
      }
    }
    ml = 1;
  } else {
    mx = 0;
    my = 0;
    ml = 0;
  }

  // ── 회피 ──
  if (dash && p.dashT <= 0 && p.dashCharges > 0 && p.iframes < 0.05) {
    // 벽 쪽으로는 피하지 않는다
    const nx = p.x + dashX * 120;
    const ny = p.y + dashY * 120;
    if (Math.abs(nx) > hw - 20 || Math.abs(ny) > hh - 20) {
      dashX = -dashX;
      dashY = -dashY;
    }
    mx = dashX;
    my = dashY;
    out.dash = true;
  }

  // ── 고유 재주: 몰렸을 때 ──
  if (p.activeCd <= 0 && (crowd >= 3 || (crowd >= 1 && p.hp < p.maxHp * 0.4))) out.skill = true;

  out.mx = mx;
  out.my = my;
  return out;
}

/** 모든 자리의 조작을 한꺼번에 (World.step 에 그대로 넘긴다). 남의 기기가 움직이는 자리는 null */
export function botInputs(world: WorldView, out: Array<InputFrame | null> = [], care = 1): Array<InputFrame | null> {
  out.length = 0;
  const ps = world.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    out[p.slot] = p.local ? botInput(world, p.slot, care) : null;
  }
  return out;
}
