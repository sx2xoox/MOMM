/**
 * 사람 손. tools/bot 의 봇을 감싸 사람처럼 늦고 빗나가게 한다(봇 파일은 고치지 않는다 — tests/bot 이 기대는 봇이다).
 *
 *  - 눈: 위협(닭의 탄 · 장판 · 돌진)은 나타난 지 REACT 초가 지나야 보인다. 봇에게는 그만큼 늦게 보여 준다.
 *    봇은 마지막 순간에 피하는 규칙이라, 짧은 전조 · 가까이서 쏜 탄은 피하지 못하게 된다.
 *  - 겨눔: 봇이 고른 표적으로 REACT 초 늦게 옮겨 간다. 앞질러 겨누기는 LEAD 만큼만 하고,
 *    표적의 빠르기와 거리를 따라 커지는 흔들림(몇 도)을 더한다. 흔들림은 천천히 흐른다(한 발마다 따로 튀지 않는다).
 *  - 회피: 봇은 닿기 직전에 정확히 피한다. 사람은 그 때를 0–dashJitter 초 사이로 늦게 누른다(때를 맞추는 손의 어긋남).
 *  - 고유 재주: 봇이 쓰려는 때보다 SKILL_LATE 초 늦게 누른다(그동안 사정이 풀리면 누르지 않는다).
 *  - 눈썰미(care): 봇의 care 를 그대로 받는다. 너무 북적일 때 몇몇 위협을 아예 못 보는 몫이다.
 *  - 생각의 박자(decide): 0 이면 틱마다 새로 정한다. 0 보다 크면 그 간격으로만 새로 정하고, 사이에는 정한 걸음 · 겨눔 · 쏘기를 그대로 둔다
 *    (회피와 고유 재주 누르기도 정하는 때에만 한다).
 * 손은 둘이다. HUMAN(사람)은 손에 익은 사람이다: 곡선과 표시는 이 손으로 단다. NOVICE(초심)는 처음 쥔 사람이다:
 * 늦게 보고(0.35초), 앞질러 겨누지 않고, 0.11초마다 생각하고, 재주를 한참 늦게 쓴다. 둘이 실제 손의 위아래를 감싼다.
 * 난수는 씨앗으로 돈다. 같은 씨앗 · 같은 세계면 같은 조작이 나온다.
 */
import type { InputFrame } from '@/input/types';
import type { Enemy, Projectile, WorldView, Zone } from '@/sim/types';
import { DT } from '@/sim/types';
import { botInput } from '../bot/bot';

export interface HumanOpts {
  /** 봇의 눈썰미 (못 보고 지나치는 위협의 몫은 1 − care) */
  care: number;
  /** 위협과 표적 바꾸기에 반응하기까지(초) */
  react: number;
  /** 고유 재주를 늦게 누르는 몫(초) */
  skillLate: number;
  /** 회피를 누르는 때의 어긋남: 봇이 누르는 때에서 0..dashJitter 초 늦게 */
  dashJitter: number;
  /** 앞질러 겨누기: 봇의 셈의 이만큼 */
  lead: number;
  /** 흔들림(도): 바탕 + 표적 빠르기 SPEED_REF 에서 더하는 몫 + 거리 DIST_REF 에서 더하는 몫 */
  aimBase: number;
  aimSpeed: number;
  aimDist: number;
  /** 흔들림이 흐르는 시간(초). 작을수록 한 발마다 따로 튄다 */
  aimTau: number;
  /** 새로 정하는 간격(초). 0 이면 틱마다 */
  decide: number;
  /** 표적 고르기: 거리에서 빼는 몫. 우는 닭 · 대장닭을 얼마나 먼저 노리는가 (봇은 520 · 140) */
  crowBias: number;
  leaderBias: number;
}

export const HUMAN: Readonly<HumanOpts> = Object.freeze({
  care: 0.8,
  react: 0.25,
  skillLate: 0.6,
  dashJitter: 0.12,
  lead: 0.6,
  aimBase: 1.5,
  aimSpeed: 3,
  aimDist: 1.5,
  aimTau: 0.3,
  decide: 0,
  crowBias: 520,
  leaderBias: 140,
});

/**
 * 초심: 키보드와 마우스를 처음 쥔 사람. 봇 위에 짠 거친 손(가장 가까운 닭을 앞지르지 않고 겨누고 0.11초마다 정하는 손)이
 * 새벽잡이를 184초에 잡으며 체력 52% 를 잃었다(사람 손은 65초 · 10%). 그 손을 흉내 낸다.
 */
export const NOVICE: Readonly<HumanOpts> = Object.freeze({
  care: 0.7,
  react: 0.35,
  skillLate: 1.5,
  dashJitter: 0.2,
  lead: 0,
  aimBase: 3,
  aimSpeed: 5,
  aimDist: 2.5,
  aimTau: 0.25,
  decide: 0.11,
  crowBias: 200,
  leaderBias: 0,
});

const SPEED_REF = 250;
const DIST_REF = 500;
const BULLET_SPEED_GUESS = 640;
const DEG = Math.PI / 180;

/** mulberry32 */
function rng32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 봇이 표적을 고르는 규칙과 같다(tools/bot pickTarget): 우는 닭 · 대장닭을 먼저(손의 crowBias · leaderBias 만큼), 그다음 가까운 순 */
function preferred(w: WorldView, x: number, y: number, o: HumanOpts): Enemy | null {
  let best: Enemy | null = null;
  let bs = Infinity;
  for (const e of w.enemies) {
    if (e.dead || e.spawnT > 0) continue;
    let score = Math.hypot(e.x - x, e.y - y);
    if (e.leader) score -= o.leaderBias;
    if (e.crow > 0) score -= o.crowBias;
    if (score < bs) {
      bs = score;
      best = e;
    }
  }
  return best;
}

/** 봇에게 보여 줄, REACT 만큼 늦은 세계. 위치는 지금 것, 위협은 REACT 초를 넘긴 것만 */
class LateView {
  w!: WorldView;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  /** 닭 id → 돌진 전조(windup)나 돌진(attack)을 시작한 때 */
  private readonly lunge = new Map<number, number>();
  /** 돌진을 아직 못 본 닭에게 씌우는 겉: anim 만 walk 다 */
  private readonly masks = new Map<number, Enemy>();
  private readonly seenAt = new Map<number, number>();

  constructor(private readonly react: number) {}

  /** 새 싸움(시계와 id 가 처음부터 다시 센다) */
  reset(): void {
    this.lunge.clear();
    this.masks.clear();
    this.seenAt.clear();
  }

  update(w: WorldView): void {
    this.w = w;
    const now = w.time;
    this.enemies.length = 0;
    for (const e of w.enemies) {
      if (e.anim === 'windup' || e.anim === 'attack') {
        if (!this.lunge.has(e.id)) this.lunge.set(e.id, now);
      } else this.lunge.delete(e.id);
      const since = this.lunge.get(e.id);
      if (e.anim === 'attack' && since !== undefined && now - since < this.react) {
        let m = this.masks.get(e.id);
        if (m === undefined) {
          m = Object.create(e) as Enemy;
          this.masks.set(e.id, m);
        }
        m.anim = 'walk';
        this.enemies.push(m);
      } else this.enemies.push(e);
    }
    if (this.masks.size > 256) this.masks.clear();
    // 탄: age 는 쏜 때부터. 손님 복제본처럼 age 가 없는 탄도 처음 본 때부터 센다
    this.projectiles.length = 0;
    for (const b of w.projectiles) {
      if (b.team !== 1) continue;
      let t0 = this.seenAt.get(b.id);
      if (t0 === undefined) {
        t0 = now - Math.max(0, b.age);
        this.seenAt.set(b.id, t0);
      }
      if (now - t0 >= this.react) this.projectiles.push(b);
    }
    if (this.seenAt.size > 4096) {
      const live = new Set(w.projectiles.map((b) => b.id));
      for (const id of [...this.seenAt.keys()]) if (!live.has(id)) this.seenAt.delete(id);
    }
    this.zones.length = 0;
    for (const z of w.zones) if (z.team !== 1 || z.age >= this.react) this.zones.push(z);
  }
}

/** WorldView 를 감싸 enemies · projectiles · zones 만 늦은 것으로 바꾼다 */
function lateProxy(late: LateView): WorldView {
  return new Proxy({} as WorldView, {
    get(_t, key) {
      if (key === 'enemies') return late.enemies;
      if (key === 'projectiles') return late.projectiles;
      if (key === 'zones') return late.zones;
      const v = (late.w as unknown as Record<string | symbol, unknown>)[key];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(late.w) : v;
    },
  });
}

/**
 * 밤손님이 닭의 네모 장판 안에 있으면 나올 쪽(단위 벡터). 네모의 짧은 축으로 나오되, 나온 자리가 마당 밖이면 반대쪽,
 * 둘 다 마당 안이면 가까운 쪽. 네모 안이 아니면 null.
 */
function rectEscape(w: WorldView, x: number, y: number, margin: number): { x: number; y: number } | null {
  const hw = w.arena.w / 2 - margin;
  const hh = w.arena.h / 2 - margin;
  for (const z of w.zones) {
    if (z.dead || z.team !== 1 || z.shape.kind !== 'rect') continue;
    const s = z.shape;
    const c = Math.cos(z.angle);
    const sn = Math.sin(z.angle);
    const dx = x - z.x;
    const dy = y - z.y;
    const u = dx * c + dy * sn;
    const v = -dx * sn + dy * c;
    if (Math.abs(u) > s.w / 2 + margin || Math.abs(v) > s.h / 2 + margin) continue;
    // 짧은 축: 국소 x(angle 쪽) 아니면 국소 y
    const alongX = s.w <= s.h;
    const half = (alongX ? s.w : s.h) / 2 + margin;
    const ax = alongX ? c : -sn;
    const ay = alongX ? sn : c;
    const k = alongX ? u : v;
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const sgn of [1, -1]) {
      const ex = z.x + (alongX ? 0 : u * c) + (alongX ? -v * sn : 0) + ax * sgn * half;
      const ey = z.y + (alongX ? 0 : u * sn) + (alongX ? v * c : 0) + ay * sgn * half;
      const inArena = Math.abs(ex) <= hw && Math.abs(ey) <= hh;
      const d = Math.abs(sgn * half - k) + (inArena ? 0 : 1e6);
      if (d < bestD) {
        bestD = d;
        best = { x: ax * sgn, y: ay * sgn };
      }
    }
    return best;
  }
  return null;
}

/** 사람 손 하나 (자리 하나). 판 하나에 하나를 만든다 */
export class HumanHand {
  readonly o: HumanOpts;
  private readonly rand: () => number;
  private readonly late: LateView;
  private readonly view: WorldView;
  /** 지금 겨누는 표적 · 바꾸려는 표적과 그걸 본 때 */
  private cur = -1;
  private want = -1;
  private wantAt = 0;
  /** 마지막으로 겨눈 각도 (표적을 잃은 동안 그대로 쏜다) */
  private aim = 0;
  private aimDist = 200;
  /** 흐르는 흔들림 (단위 없는 정규값, 표준편차 1) */
  private wobble = 0;
  private skillAt = -1;
  /** 누르기로 한 회피: 누를 때 · 방향 (-1 = 없음) */
  private dashAt = -1;
  private dashX = 0;
  private dashY = 0;
  private lastTime = -1;
  /** 생각의 박자: 다음에 새로 정할 때와 그때까지 쥐고 있는 조작 */
  private nextDecide = -1;
  private readonly held: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };

  constructor(seed: string, opts: Partial<HumanOpts> = {}) {
    this.o = { ...HUMAN, ...opts };
    this.rand = rng32(hash(`human/${seed}`));
    this.late = new LateView(this.o.react);
    this.view = lateProxy(this.late);
  }

  private gauss(): number {
    const u = Math.max(1e-9, this.rand());
    const v = this.rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  input(world: WorldView, slot: number): InputFrame {
    // 싸움이 바뀌면 시계와 id 가 처음부터 다시 센다
    if (world.time < this.lastTime) {
      this.cur = -1;
      this.want = -1;
      this.skillAt = -1;
      this.dashAt = -1;
      this.nextDecide = -1;
      this.late.reset();
    }
    this.lastTime = world.time;
    if (this.o.decide > 0) {
      // 정한 사이에는 쥔 조작 그대로 (누르는 것은 다시 누르지 않는다)
      if (this.nextDecide >= 0 && world.time < this.nextDecide - 1e-9) {
        this.held.dash = false;
        this.held.skill = false;
        this.held.interact = false;
        return { ...this.held };
      }
      this.nextDecide = world.time + this.o.decide;
    }
    const out = this.think(world, slot);
    if (this.o.decide > 0) Object.assign(this.held, out);
    return out;
  }

  private think(world: WorldView, slot: number): InputFrame {
    this.late.update(world);
    const out = botInput(this.view, slot, this.o.care);
    const p = world.getPlayer(slot);
    if (p === null || !p.alive || p.downed) return out;
    const now = world.time;

    // ── 흔들림: 오른슈타인-울렌벡 과정, 정규값 ──
    const k = Math.min(1, (this.o.decide > 0 ? this.o.decide : DT) / this.o.aimTau);
    this.wobble += -this.wobble * k + Math.sqrt(2 * k) * this.gauss();

    // ── 표적: 봇이 고른 것으로 REACT 늦게 옮긴다. 쓰러진 표적에서 다음으로 옮길 때도 ──
    const pick = world.combat.cleared ? null : preferred(world, p.x, p.y, this.o);
    const pickId = pick === null ? -1 : pick.id;
    if (pickId === this.cur) this.want = pickId;
    else {
      if (pickId !== this.want) {
        this.want = pickId;
        this.wantAt = now;
      }
      if (now - this.wantAt >= this.o.react) this.cur = this.want;
    }
    const t = this.cur >= 0 ? world.getEnemy(this.cur) : null;
    if (t !== null && !t.dead) {
      const td = Math.hypot(t.x - p.x, t.y - p.y);
      const lead = (td / BULLET_SPEED_GUESS) * this.o.lead;
      const ax = t.x + t.vx * lead;
      const ay = t.y + t.vy * lead;
      const sp = Math.hypot(t.vx, t.vy);
      const sigma = (this.o.aimBase + this.o.aimSpeed * Math.min(1, sp / SPEED_REF) + this.o.aimDist * Math.min(1, td / DIST_REF)) * DEG;
      this.aim = Math.atan2(ay - p.y, ax - p.x) + sigma * this.wobble;
      this.aimDist = Math.max(40, td * (1 + 0.06 * this.wobble));
    }
    // 표적이 없거나 바꾸는 중이면 마지막 각도 그대로 (봇이 쏘려 하면 쏜다)
    out.aim = this.aim;
    out.aimDist = this.aimDist;

    // ── 네모 장판에서 나오기: 봇은 네모의 긴 변이 angle 쪽이라고 보고 늘 그 옆(가까운 쪽)으로 비킨다.
    //    세로로 긴 네모(계룡의 옆 띠)에서는 띠를 따라 걷고, 벽에 붙은 띠에서는 벽 쪽으로 간다.
    //    사람은 짧은 쪽으로, 마당 안쪽의 빈 땅으로 나온다 ──
    const esc = rectEscape(this.view, p.x, p.y, p.radius + 14);
    if (esc !== null) {
      out.mx = esc.x;
      out.my = esc.y;
    }

    // ── 회피: 봇이 누른 때보다 조금 늦게, 그때 정한 방향으로 ──
    if (out.dash && this.dashAt < 0) {
      this.dashAt = now + this.rand() * this.o.dashJitter;
      this.dashX = out.mx;
      this.dashY = out.my;
    }
    out.dash = false;
    if (this.dashAt >= 0 && now >= this.dashAt) {
      this.dashAt = -1;
      if (p.dashT <= 0 && p.dashCharges > 0) {
        out.dash = true;
        out.mx = this.dashX;
        out.my = this.dashY;
      }
    }

    // ── 고유 재주: 늦게 ──
    if (out.skill) {
      if (this.skillAt < 0) this.skillAt = now;
      out.skill = now - this.skillAt >= this.o.skillLate;
      if (out.skill) this.skillAt = -1;
    } else this.skillAt = -1;
    return out;
  }
}
