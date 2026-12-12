import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import { DT } from '@/sim/types';
import { EGG_IDS, eggsAlive, expireEggs } from '../enemies/_egg';
import { EGG_BLAST } from '../projectiles/eb-egg';
import { ahead, daze, first, hold, mates, sinkAway } from './_kit';

/**
 * 알할멈 — 초경의 우두머리, 둥지에서 안 나오는 늙은 암탉 (docs/plan/bosses.md 3장). 솎아내기다.
 *  고유 규칙 「알은 깨지 않으면 깬다」: 싸움터에 알(곁닭 품은알 · 맏이알 · 왕란)이 쌓이고, 깨지 않은 알은 닭이 된다.
 *  서열 「한 배」: 알 낳기 한 번이 한 무리다. 대장은 맏이알이다. 맏이알을 먼저 깨면 그 배가 통째로 곯고,
 *  맏이알이 깨면 암탉이 나와 그 배를 거느린다. 알마다 깨어나는 시계(전조 원)가 찬다.
 *  단계 0 (체력 62% 까지): 알 낳기 · 알 던지기 · 엉덩방아 · 굴리기.
 *  단계 1 (30% 까지): 머릿수건을 고쳐 매고, 쌍둥지 · 알비가 더해진다. 한 배가 여섯 알이 된다.
 *  단계 2: 품을 뒤진 뒤 첫 무늬로 왕란을 낳는다. 걸음이 빨라지고 숨 고르기가 짧다.
 * 덧그림(rigs/bosses/alhalmeom)이 읽는 신호: windup 때 엉덩이 밑으로 알이 반쯤 나온다 · stun(숨 고르기) 때 부채질 ·
 * 단계 1 의 풀린 머릿수건과 삐져나온 짚 · 단계 2 의 빈 날개 밑. 그래서 낳기 전에는 windup, 틈은 daze 로 둔다.
 */

const OUCH: LText = { ko: '아이고 허리야.' };
const ONE_MORE: LText = { ko: '한 배 더 낳아야겠다.' };
const SAVED: LText = { ko: '이건 아껴 둔 거다.' };
const ELDEST: LText = { ko: '맏이부터 깨는 놈이 어디 있나.' };

/** 한 배의 품은알이 맏이알 둘레에 서는 고리의 반지름. 품은알 사이로 맏이알을 겨눠야 한다 */
const RING = 58;
/** 알비: 던지는 알 사이 간격과 체공. 터지는 알(eb.egg)도 낳는 알과 같이 1.1초를 날아 전조 1.1초 뒤에 떨어진다 */
const ALBI_GAP = 0.15;
const ALBI_AIR = 1.1;
/** 엉덩방아 · 굴리기 사이에 던지는 알 하나의 체공(eb.egg 정의 그대로) */
const EGG_AIR = 0.9;

/** 알 낳을 자리의 전조 원. 해롭지 않은 것은 알빛(henCream)으로 깐다 */
function nestMark(ctx: BossCtx, x: number, y: number, r: number, delay: number): void {
  ctx.zone(ctx.boss, { x, y, shape: { kind: 'circle', r }, visual: 'telegraph', color: P.henCream, delay, duration: 0, damage: 0 });
}

/** 싸움터 안으로 끌어들인다 */
function inside(ctx: BossCtx, x: number, y: number, margin: number): { x: number; y: number } {
  const hw = ctx.arena.w / 2 - margin;
  const hh = ctx.arena.h / 2 - margin;
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

/** 가장 늦게 나온 그 id 의 닭 */
function newest(ctx: BossCtx, id: string): Enemy | null {
  let best: Enemy | null = null;
  for (const e of mates(ctx.world, id)) if (best === null || e.id > best.id) best = e;
  return best;
}

/**
 * 한 배를 놓는다. 맏이알 하나를 (x, y) 에 새 무리의 대장으로 세우고, 그 무리에 품은알 n 개를 둘레 58 의 고리에 놓는다.
 * 맏이알이 한가운데라 어느 쪽에서 쏘든 품은알 사이를 겨눠야 한다. 놓은 맏이알(없으면 null)
 */
function layBrood(ctx: BossCtx, x: number, y: number, n: number): Enemy | null {
  const before = newest(ctx, 'majial')?.id ?? -1;
  ctx.summonFlock([{ enemy: 'majial', count: 1 }], { x, y, r: 0 });
  const head = newest(ctx, 'majial');
  if (head === null || head.id <= before) return null;
  const turn = ctx.rng.angle();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    ctx.spawn('pumeunal', head.x + Math.cos(a) * RING, head.y + Math.sin(a) * RING, { flockId: head.flockId, spawnT: 0.4 });
  }
  ctx.fx('dust', x, y + 8, { s: 1.4, c: P.paperAged });
  return head;
}

/** 던진 알 하나: 떨어질 자리에 전조 원을 깔고 던진다 */
function throwEgg(ctx: BossCtx, x: number, y: number, damage: number): void {
  const b = ctx.boss;
  ctx.shoot(b, { proj: 'eb.egg', angle: Math.atan2(y - b.y, x - b.x), speed: 0, damage, tx: x, ty: y, tell: EGG_BLAST, airtime: EGG_AIR });
}

/** (cx, cy) 둘레 60–260 에 서로 80 넘게 떨어진 n 자리 */
function scatter(ctx: BossCtx, cx: number, cy: number, n: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    let pick = inside(ctx, cx, cy, 40);
    for (let k = 0; k < 40; k++) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(60, 260);
      const q = inside(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 40);
      pick = q;
      if (out.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 80)) break;
    }
    out.push(pick);
  }
  return out;
}

/** 맏이알이 맞아서 깨졌으면(맏이알이 e.data.eldest 에 적는다) 다음 무늬 앞에서 한마디 한다 */
function voiced(run: (ctx: BossCtx) => Script): (ctx: BossCtx) => Script {
  return function* (ctx: BossCtx): Script {
    const d = ctx.boss.data;
    const at = d.eldest;
    if (at !== undefined && at > (d.eldestSaid ?? -1)) {
      d.eldestSaid = at;
      ctx.bark(ELDEST);
    }
    yield* run(ctx);
  };
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/**
 * 알 낳기: 그 자리에 서서 둥지 자리(전조 원 80, 0.8초)를 보이고, 한 배를 놓고, 표적 쪽으로 96 옮겨 앉아 맏이알을 몸으로 가린 뒤
 * 숨을 고른다(틈 2.4초, 단계 2 는 1.8초). 맏이알은 놓인 지 7.1초, 품은알은 9.4초에 깬다.
 */
function* alnatgi(ctx: BossCtx): Script {
  if (eggsAlive(ctx.world) >= 22) return;
  const b = ctx.boss;
  const t0 = ctx.time;
  const x = b.x;
  const y = b.y;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  nestMark(ctx, x, y, 80, 0.8);
  yield 0.8;
  layBrood(ctx, x, y, ctx.phase >= 1 ? 6 : 5);
  ctx.setAnim(b, 'idle');
  yield 0.1;
  const t = ctx.target(b);
  if (t !== null) {
    const a = Math.atan2(t.y - y, t.x - x);
    const to = inside(ctx, x + Math.cos(a) * 96, y + Math.sin(a) * 96, b.radius + 10);
    yield* ctx.moveTo(to.x, to.y, 3, 0.7);
  }
  // 옮겨 앉기가 일찍 끝나도 숨 고르기는 놓기 시작한 지 1.6초에 든다
  const left = 1.6 - (ctx.time - t0);
  if (left > DT / 2) yield* hold(ctx, left, () => ctx.stop(b));
  yield* daze(ctx, ctx.phase >= 2 ? 1.8 : 2.4, OUCH);
}

/** 알 던지기: 표적 자리, 걷던 쪽 0.9초 앞, 그 둘의 가운데에서 옆으로 90 (단계 1 은 반대 옆도, 단계 2 는 더 앞도) */
function* aldeonjigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const n = 3 + Math.min(2, ctx.phase);
  ctx.setAnim(b, 'windup');
  yield 0.5;
  let ax = 0;
  let ay = 0;
  let bx = 0;
  let by = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    const t = ctx.target(b);
    if (t === null) break;
    let x = t.x;
    let y = t.y;
    if (i === 0) {
      ax = x;
      ay = y;
      // 옆: 걷던 쪽에 수직. 서 있었으면 할멈 → 표적 쪽에 수직
      const v = Math.hypot(t.vx, t.vy);
      const fx = v > 20 ? t.vx / v : (t.x - b.x) / (Math.hypot(t.x - b.x, t.y - b.y) || 1);
      const fy = v > 20 ? t.vy / v : (t.y - b.y) / (Math.hypot(t.x - b.x, t.y - b.y) || 1);
      sx = -fy;
      sy = fx;
    } else if (i === 1) {
      x = t.x + t.vx * 0.9;
      y = t.y + t.vy * 0.9;
      bx = x;
      by = y;
    } else if (i === 2) {
      x = (ax + bx) / 2 + sx * 90;
      y = (ay + by) / 2 + sy * 90;
    } else if (i === 3) {
      x = (ax + bx) / 2 - sx * 90;
      y = (ay + by) / 2 - sy * 90;
    } else {
      x = t.x + t.vx * 1.8;
      y = t.y + t.vy * 1.8;
    }
    const p = inside(ctx, x, y, 30);
    throwEgg(ctx, p.x, p.y, 10);
    ctx.setAnim(b, 'attack');
    if (i < n - 1) yield 0.35;
  }
  ctx.setAnim(b, 'idle');
  yield 0.4;
}

/** 엉덩방아: 맏이알 곁에 붙은 밤손님을 쫓아 뛰어 앉는다. 내려앉은 뒤 0.8초 주저앉아 있다 */
function* eongdeongbanga(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t === null) return;
  yield* ctx.leap(t.x, t.y, { airtime: 0.7, radius: 150, damage: 16 });
  ctx.stop(b);
  ctx.fx('feathers', b.x, b.y - b.radius, { n: 5, c: P.henCream });
  yield 0.8;
}

/** 굴리기: 바닥에 선(길이 1000 · 폭 72)을 0.8초 보이고 알을 굴린다. 단계 1 은 둘(±0.22), 단계 2 는 셋(0, ±0.3) */
function* gulligi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const base = ctx.aim(b);
  const offs = ctx.phase >= 2 ? [0, -0.3, 0.3] : ctx.phase >= 1 ? [-0.22, 0.22] : [0];
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  for (const o of offs) {
    ctx.zone(b, { x: b.x, y: b.y, angle: base + o, shape: { kind: 'line', len: 1000, width: 72 }, visual: 'telegraph', delay: 0.8, duration: 0, damage: 0 });
  }
  yield 0.8;
  ctx.setAnim(b, 'attack');
  for (const o of offs) ctx.shoot(b, { proj: 'eb.roll', angle: base + o, speed: 240, damage: 14, life: 4.2 });
  ctx.fx('dust', b.x, b.y + 10, { a: base, s: 1.2 });
  yield 0.5;
  ctx.setAnim(b, 'idle');
}

/** 쌍둥지: 좌우 220 두 자리에 둥지 자리(1.0초)를 보이고 두 배를 한꺼번에(배마다 맏이알 1 + 품은알 4) 놓은 뒤 틈 2.0초 */
function* ssangdungji(ctx: BossCtx): Script {
  if (eggsAlive(ctx.world) >= 16) return;
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  const spots = [-1, 1].map((s) => inside(ctx, b.x + s * 220, b.y, 90));
  for (const s of spots) nestMark(ctx, s.x, s.y, 80, 1.0);
  yield 1.0;
  for (const s of spots) layBrood(ctx, s.x, s.y, 4);
  yield* daze(ctx, 2.0);
}

/**
 * 알비: 날개로 알을 쳐 올려(0.7초) 표적 둘레 60–260 의 여섯 자리에 0.15초 간격으로 뿌린다. 넷은 터지는 알(전조는 탄에 묶인 lobTell),
 * 둘은 낳는 알(전조 알빛, 피해 없음, 떨어져 품은알이 된다). 단계 2 는 아홉 가운데 넷이 낳는 알이다.
 * 전부 던지는 그 틱에 전조가 서고 1.1초를 날아 떨어진다.
 */
function* albi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 2;
  const n = late ? 9 : 6;
  const lays = late ? 4 : 2;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.7;
  const t = ctx.target(b);
  if (t === null) return;
  const spots = scatter(ctx, t.x, t.y, n);
  const kinds = ctx.rng.shuffle(spots.map((_, i) => i < lays));
  let i = 0;
  ctx.setAnim(b, 'attack');
  yield* hold(ctx, (n - 1) * ALBI_GAP + 2 * DT, (tt) => {
    for (; i < n && tt >= i * ALBI_GAP - 1e-6; i++) {
      const s = spots[i]!;
      const angle = Math.atan2(s.y - b.y, s.x - b.x);
      if (kinds[i] === true) {
        // 낳는 알: 해롭지 않으니 전조를 알빛으로 던지는 쪽이 깐다. 주인 없는 자리라 단계가 바뀌어도 남는다
        ctx.zone(null, { x: s.x, y: s.y, shape: { kind: 'circle', r: 30 }, visual: 'telegraph', color: P.henCream, delay: ALBI_AIR, duration: 0, damage: 0 });
        ctx.shoot(b, { proj: 'eb.layegg', angle, speed: 0, damage: 0, tx: s.x, ty: s.y });
      } else {
        // 터지는 알: 전조 원은 엔진이 탄에 묶어 깐다(lobTell). 단계가 바뀌거나 무늬가 끊겨도 전조와 알이 함께 간다
        ctx.shoot(b, { proj: 'eb.egg', angle, speed: 0, damage: 10, tx: s.x, ty: s.y, tell: EGG_BLAST, airtime: ALBI_AIR });
      }
    }
  });
  ctx.setAnim(b, 'idle');
  yield 0.4;
}

/**
 * 왕란: 싸움터 안쪽으로 걸어가(2초 안) 둥지 자리(90, 1.2초)를 보이고 왕란을 낳는다. 3초 동안 왕란과 표적 사이에 선다.
 * 12.6초 뒤 씨암탉이 나온다. 산 왕란이 있으면 낳지 않는다.
 */
function* wangnanPattern(ctx: BossCtx): Script {
  if (mates(ctx.world, 'wangnan').length > 0) return;
  const b = ctx.boss;
  const to = ctx.randomPoint(300);
  yield* ctx.moveTo(to.x, to.y, 2.4, 2);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  const x = b.x;
  const y = b.y;
  nestMark(ctx, x, y, 90, 1.2);
  yield 1.2;
  const egg = ctx.spawn('wangnan', x, y, { spawnT: 0.6 });
  ctx.bark(SAVED);
  ctx.fx('dust', x, y + 10, { s: 1.6, c: P.paperAged });
  ctx.setAnim(b, 'idle');
  if (egg === null) return;
  yield* hold(ctx, 3, () => {
    const t = ctx.target(b);
    if (t === null || egg.dead) {
      ctx.stop(b);
      return;
    }
    const a = Math.atan2(t.y - egg.y, t.x - egg.x);
    const gap = egg.radius + b.radius + 14;
    const gx = egg.x + Math.cos(a) * gap;
    const gy = egg.y + Math.sin(a) * gap;
    if (Math.hypot(gx - b.x, gy - b.y) > 8) {
      ctx.moveToward(b, gx, gy, 2);
      ctx.setAnim(b, 'walk');
    } else {
      ctx.stop(b);
      ctx.setAnim(b, 'idle');
    }
  });
  ctx.setAnim(b, 'idle');
}

/** 단계 1 에 들 때(1.4초): 머릿수건을 고쳐 맨다 */
function* retie(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'hurt');
  ctx.bark(ONE_MORE);
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 0.8;
}

/** 단계 2 에 들 때(1.0초): 품을 뒤진다. 날개 밑의 왕란이 나올 차례다 */
function* rummage(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  ctx.fx('feathers', b.x, b.y - b.radius, { n: 6, c: P.henCream });
  yield 1.0;
  ctx.setAnim(b, 'idle');
}

/**
 * 쓰러질 때(3.2초 안팎): 주저앉는다 → 남은 알이 한꺼번에 떤다 → 둥지에 가까운 알부터 차례로 금 가며 걷힌다(껍데기만 흩고
 * 아무것도 나오지 않는다, 다 해서 0.5초 안) → 누운 몸이 둥지째 땅에 잠긴다(0.9초)
 */
function* slump(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'hurt');
  yield 0.4;
  ctx.setAnim(b, 'stun');
  ctx.fx('dust', b.x, b.y + 10, { s: 1.8, c: P.paperAged });
  yield 0.4;
  // 남은 알이 한꺼번에 떤다: 움찔(hurt)과 가만히(idle)를 번갈아 0.6초씩 두 번
  for (let k = 0; k < 2; k++) {
    for (const id of EGG_IDS) for (const e of mates(ctx.world, id)) ctx.fx('dust', e.x, e.y, { s: 0.5 });
    yield* hold(ctx, 0.6, (t) => {
      const on = Math.floor(t / 0.1) % 2 === 0;
      for (const id of EGG_IDS) for (const e of mates(ctx.world, id)) ctx.setAnim(e, on ? 'hurt' : 'idle');
    });
  }
  // 남은 알은 처치가 아니다: 엔진이 남은 닭을 쓰러뜨리기 전에 거둔다. 한꺼번에 툭 사라지지 않게 가까운 것부터 차례로
  const near = (e: Enemy): number => Math.hypot(e.x - b.x, e.y - b.y);
  const eggs = EGG_IDS.flatMap((id) => mates(ctx.world, id)).sort((p, q) => near(p) - near(q));
  const gap = Math.min(0.1, 0.5 / Math.max(1, eggs.length));
  for (const e of eggs) {
    if (e.dead) continue;
    ctx.expire(e);
    yield gap;
  }
  expireEggs(ctx);
  yield* sinkAway(ctx);
}

const ALNAT: BossPattern = { id: 'alnatgi', weight: 3, cooldown: 9, run: voiced(alnatgi) };
const DEONJI: BossPattern = { id: 'aldeonjigi', weight: 3, cooldown: 2.5, range: [220, 900], run: voiced(aldeonjigi) };
const BANGA: BossPattern = { id: 'eongdeongbanga', weight: 2, cooldown: 4, range: [0, 320], run: voiced(eongdeongbanga) };
const GULLI: BossPattern = { id: 'gulligi', weight: 2, cooldown: 5, range: [320, 1300], run: voiced(gulligi) };
const SSANG: BossPattern = { id: 'ssangdungji', weight: 2, cooldown: 13, run: voiced(ssangdungji) };
const ALBI: BossPattern = { id: 'albi', weight: 2, cooldown: 8, range: [0, 900], run: voiced(albi) };
const WANGNAN: BossPattern = { id: 'wangnan', weight: 1, cooldown: 20, run: voiced(wangnanPattern) };

export default defineBoss({
  id: 'alhalmeom',
  name: { ko: '알할멈' },
  title: { ko: '둥지에서 안 나오는 이' },
  act: 1,
  look: {
    body: 'fat',
    size: 150,
    palette: { body: P.henCream, wing: P.henBrown, tail: P.henBrown, mark: P.paperShade },
    comb: 'droop',
    wattle: true,
    tail: 'stub',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'speckled',
    extras: [{ kind: 'eggBelt' }, { kind: 'sack', amount: 0.2 }],
    gait: 0.15,
  },
  overlay: 'alhalmeom',
  // 알을 깨는 데 사격이 들어가서 띠를 줄였다
  hp: 2400,
  speed: 46,
  radius: 52,
  touch: 10,
  bar: { paper: P.henCream, ink: P.henBrown, seal: '알', edge: 'feather' },
  phases: [
    {
      until: 0.62,
      patterns: [ALNAT, DEONJI, BANGA, GULLI],
      rest: [1.4, 2.0],
      move: { kind: 'chase' },
    },
    {
      until: 0.3,
      enter: retie,
      patterns: [ALNAT, DEONJI, BANGA, GULLI, SSANG, ALBI],
      rest: [1.1, 1.6],
      move: { kind: 'chase' },
    },
    {
      until: 0,
      enter: rummage,
      // 단계 2 의 첫 무늬는 왕란. 그 뒤로는 cd 20 의 보통 무늬다
      patterns: ahead((c) => (first(c) ? WANGNAN : null), [ALNAT, DEONJI, BANGA, GULLI, SSANG, ALBI, WANGNAN]),
      rest: [0.9, 1.3],
      move: { kind: 'chase' },
      speedMul: 1.2,
    },
  ],
  intro: [{ ko: '할멈은 앉은 자리에서 알을 낳는다.' }, { ko: '일어날 생각은 처음부터 없었다.' }],
  outro: { ko: '둥지가 식었다.' },
  blurb: { ko: '낳는 것 말고는 배운 적이 없는 할멈이다.' },
  lore: [
    { ko: '마을 닭의 절반은 이 할멈 밑에서 나왔다.' },
    { ko: '맏이알이 먼저 깨면 그 배의 대장이 된다.' },
    { ko: '맏이알을 먼저 깨 두면 나머지는 곯는다.' },
  ],
  death: slump,
  theme: 1,
});
