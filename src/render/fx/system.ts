/**
 * 연출 장치. 시뮬레이션이 쌓은 FxEvent 를 받아 등록된 연출을 돌린다.
 *
 *   const fx = createFx(renderer, { settings });
 *   // 프레임마다, world.fx 를 비우기 전에:
 *   fx.play(world.fx, world);
 *
 * 여기서 하는 일: 같은 자리에서 겹친 일을 하나로 합치고, 화면 밖의 일을 거르고,
 * 바닥 자국과 히트스톱이 한꺼번에 몰리지 않게 아끼고, 입자·숫자·가장자리 뜯김을 층으로 끼워 그린다.
 * 배열은 건드리지 않는다(소리 쪽도 같은 배열을 읽는다. 비우는 것은 게임 루프의 일이다).
 */
import type { FxEvent, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { TextPainter, type FontSet } from '../hud/text';
import type { RenderSettings } from '../layers/shared';
import type { Color } from '../look';
import { Floaters } from '../numbers';
import { P } from '../palette';
import { Particles } from '../particles';
import { LAYER, type DecalKind, type DecalOpts, type FxHost } from './api';
import { findFx, type FxApi, type FxEntry, type FxRandom } from './registry';

export interface FxSystemOptions {
  settings: () => RenderSettings;
  /** 글꼴 이름. 생략하면 UI 와 같은 이름을 쓴다 */
  fonts?: Partial<FontSet>;
  /** HUD 와 글 그리개를 함께 쓸 때 넘긴다 */
  painter?: TextPainter;
  /** 숫자와 글의 배율 (설정의 글씨 크기) */
  uiScale?: () => number;
}

export interface FxStats {
  particles: number;
  numbers: number;
  /** 마지막 play 에서 받은 일의 수 / 그중 건너뛴 수 */
  events: number;
  skipped: number;
  runners: number;
  /** 지난 프레임에 연출 층들이 쓴 시간(ms): 굴리기 + 그리기 */
  ms: number;
}

export interface FxSystem {
  /** 이번 프레임의 일을 연출로 옮긴다. events 는 건드리지 않는다 */
  play(events: readonly FxEvent[], world: WorldView): void;
  /** 싸움터가 바뀔 때: 떠 있는 것과 자국 장부를 비운다 */
  clear(): void;
  destroy(): void;
  readonly particles: Particles;
  readonly numbers: Floaters;
  readonly painter: TextPainter;
  readonly stats: FxStats;
}

const OFFSCREEN_MARGIN = 150;
const DT_MAX = 0.05;
const RUNNER_CAP = 256;

/** 자국: 한꺼번에 찍을 수 있는 수와 초당 채워지는 수, 한 칸에 쌓이는 한도 */
const DECAL_BURST = 12;
const DECAL_PER_SEC = 16;
const DECAL_CELL = 56;
const DECAL_CELL_MAX = 2;
/** 이보다 큰 자국은 한 칸 한도를 따지지 않는다(폭발 그을음, 우두머리의 금) */
const DECAL_BIG = 28;

const FREEZE_MAX = 0.12;
const FREEZE_GAP = 0.2;

interface Group {
  entry: FxEntry;
  ev: FxEvent;
  times: number;
}

interface Recent {
  entry: FxEntry | null;
  ev: FxEvent;
  t: number;
  times: number;
}

interface Runner {
  t: number;
  dur: number;
  once: ((fx: FxApi) => void) | null;
  step: ((t: number, dt: number, fx: FxApi) => boolean | void) | null;
}

interface Edge {
  on: boolean;
  t: number;
  dur: number;
  strength: number;
  /** 맞은 쪽의 방향. NaN 이면 사방 */
  from: number;
  color: Color;
  seed: number;
}

const blankEvent = (): FxEvent => ({ kind: '', x: 0, y: 0 });

function copyEvent(to: FxEvent, from: Readonly<FxEvent>): void {
  to.kind = from.kind;
  to.x = from.x;
  to.y = from.y;
  to.a = from.a;
  to.s = from.s;
  to.n = from.n;
  to.c = from.c;
  to.str = from.str;
  to.id = from.id;
}

const hash01 = (n: number): number => {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

const warned = new Set<string>();

/** 이름을 모르는 연출 대신 그리는 작은 먼지 */
const FALLBACK_PUFF = { speed: [14, 44], life: [0.26, 0.42], size: [4, 7] } as const;
const fallback: FxEntry = {
  kind: '?',
  handler: (ev, fx) => fx.burst('dust', ev.x, ev.y, 3, FALLBACK_PUFF, P.ash),
  merge: 40,
  gap: 0.1,
  max: 6,
  always: false,
  used: 0,
  stamp: -1,
};

export function createFx(host: FxHost, opts: FxSystemOptions): FxSystem {
  const cam: Camera = host.camera;
  const particles = new Particles();
  const painter = opts.painter ?? new TextPainter(opts.fonts);
  const numbers = new Floaters(painter, opts.uiScale ?? (() => 1));
  const stats: FxStats = { particles: 0, numbers: 0, events: 0, skipped: 0, runners: 0, ms: 0 };

  let time = 0;
  let playStamp = 0;

  const groups: Group[] = [];
  let groupCount = 0;
  const recents: Recent[] = [];
  for (let i = 0; i < 24; i++) recents.push({ entry: null, ev: blankEvent(), t: 0, times: 0 });

  const runners: Runner[] = [];
  const memory = new Map<string, unknown>();

  let decalTokens = DECAL_BURST;
  const decalCells = new Map<number, number>();

  let lastFreezeAt = -1;
  let lastFreezeLen = 0;
  let pendingFreeze = 0;

  const edges: Edge[] = [];
  for (let i = 0; i < 4; i++) edges.push({ on: false, t: 0, dur: 0.3, strength: 0, from: NaN, color: P.white, seed: 0 });
  let edgeSeed = 1;

  const rng: FxRandom = {
    next: () => particles.rnd(),
    range: (min, max) => min + (max - min) * particles.rnd(),
    int: (min, max) => min + Math.floor(particles.rnd() * (max - min + 1)),
    sign: () => (particles.rnd() < 0.5 ? -1 : 1),
    angle: () => particles.rnd() * Math.PI * 2,
    chance: (p) => particles.rnd() < p,
    pick: (arr) => arr[Math.floor(particles.rnd() * arr.length)]!,
  };

  function decal(x: number, y: number, kind: DecalKind, o?: DecalOpts): boolean {
    if (decalTokens < 1) return false;
    const big = (o?.size ?? 0) >= DECAL_BIG;
    const key = (Math.floor(x / DECAL_CELL) + 4096) * 8192 + Math.floor(y / DECAL_CELL) + 4096;
    const have = decalCells.get(key) ?? 0;
    if (!big && have >= DECAL_CELL_MAX) return false;
    decalTokens -= big ? 2 : 1;
    decalCells.set(key, have + 1);
    host.decal(x, y, kind, o);
    return true;
  }

  // 먹방울이 바닥에 닿으면 자국이 된다
  const splatOpts: DecalOpts = { size: 4, color: P.ink };
  particles.onSplat = (x, y, size, color) => {
    splatOpts.size = size * 1.9;
    splatOpts.color = color;
    decal(x, y, 'ink', splatOpts);
  };

  const api: FxApi & { world: WorldView } = {
    world: null as unknown as WorldView,
    get time() {
      return time;
    },
    rng,
    get settings() {
      return opts.settings();
    },
    get load() {
      return particles.load;
    },

    burst(kind, x, y, n, spec, color) {
      particles.burst(kind, x, y, n, spec, color);
    },
    count(n, min = 1) {
      const load = particles.load;
      if (load < 0.25) return n;
      // 통이 찰수록 덜 뿌린다. 70% 를 넘기면 최소만
      const k = load >= 0.7 ? 0 : 1 - (load - 0.25) / 0.45;
      return Math.max(min, Math.round(n * k));
    },
    ring(x, y, radius, color, o) {
      particles.ring(x, y, radius, color, o);
    },
    shard(x, y, radius, start, span, color, to, width, life) {
      particles.shard(x, y, radius, start, span, color, to, width, life);
    },
    slash(x, y, angle, radius, color, o) {
      particles.slash(x, y, angle, radius, color, o);
    },
    beam(x, y, angle, length, color, o) {
      particles.beam(x, y, angle, length, color, o);
    },
    bolt(x, y, angle, length, color, o) {
      particles.bolt(x, y, angle, length, color, o);
    },
    flare(x, y, height, color, o) {
      particles.flare(x, y, height, color, o);
    },
    crown(x, y, z, vx, vy, vz) {
      particles.crown(x, y, z, vx, vy, vz);
    },

    shake(amount) {
      if (amount > 0) host.shake(amount);
    },
    flash(color, strength, seconds) {
      host.flash(color, strength, seconds);
    },
    edge(strength, seconds = 0.3, from, color = P.white) {
      let slot = edges[0]!;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i]!;
        if (!e.on) {
          slot = e;
          break;
        }
        // 다 찼으면 가장 많이 물러난 것을 내준다
        if (e.t / e.dur > slot.t / slot.dur) slot = e;
      }
      slot.on = true;
      slot.t = 0;
      slot.dur = seconds;
      slot.strength = Math.min(1, strength);
      slot.from = from ?? NaN;
      slot.color = color;
      slot.seed = edgeSeed = (edgeSeed + 7919) | 0;
    },
    freeze(seconds) {
      const s = Math.min(FREEZE_MAX, seconds);
      if (s <= 0) return;
      // 잇달아 멈추면 게임이 끊겨 보인다: 방금 멈췄으면 더 긴 요청만 받는다
      if (time - lastFreezeAt < FREEZE_GAP && s <= lastFreezeLen) return;
      lastFreezeAt = time;
      lastFreezeLen = s;
      // 지금 멈추면 맞기 전 그림이 붙잡힌다: 이번 프레임을 다 그린 뒤에 멈춘다
      pendingFreeze = Math.max(pendingFreeze, s);
    },
    decal,
    light(x, y, radius, color, strength, seconds) {
      host.lightPulse(x, y, radius, color, strength, seconds);
    },

    number(x, y, value, style, target) {
      if (!opts.settings().damageNumbers) return;
      numbers.number(x, y, value, style, target);
    },
    text(x, y, str, o) {
      numbers.text(x, y, str, o);
    },

    after(seconds, fn) {
      if (runners.length >= RUNNER_CAP) return;
      runners.push({ t: 0, dur: Math.max(0, seconds), once: fn, step: null });
    },
    run(seconds, fn) {
      if (runners.length >= RUNNER_CAP) return;
      runners.push({ t: 0, dur: Math.max(0, seconds), once: null, step: fn });
    },
    mem<T>(key: string, make: () => T): T {
      let v = memory.get(key) as T | undefined;
      if (v === undefined) {
        v = make();
        memory.set(key, v);
      }
      return v;
    },
    onScreen(x, y, margin = 0) {
      return cam.sees(x, y, margin);
    },
  };

  function call(entry: FxEntry, ev: Readonly<FxEvent>, times: number): void {
    try {
      entry.handler(ev, api, times);
    } catch (err) {
      if (!warned.has(`!${entry.kind}`)) {
        warned.add(`!${entry.kind}`);
        console.error(`[fx] '${entry.kind}' 연출이 실패했다`, err);
      }
    }
  }

  function lookup(kind: string): FxEntry {
    const e = findFx(kind);
    if (e) return e;
    if (import.meta.env.DEV && !warned.has(kind)) {
      warned.add(kind);
      console.warn(`[fx] 등록되지 않은 연출 '${kind}' — src/render/fx 에 defineFx('${kind}', …) 를 더한다`);
    }
    return fallback;
  }

  /** 합쳐진 한 묶음을 내보낸다. 같은 자리에서 방금 났으면 다음 번에 얹는다 */
  function fire(g: Group): void {
    const entry = g.entry;
    if (entry.gap <= 0) {
      call(entry, g.ev, g.times);
      return;
    }
    const r2 = entry.merge * entry.merge;
    let free: Recent | null = null;
    for (let i = 0; i < recents.length; i++) {
      const r = recents[i]!;
      if (r.entry === null) {
        free ??= r;
        continue;
      }
      if (r.entry !== entry) continue;
      const dx = r.ev.x - g.ev.x;
      const dy = r.ev.y - g.ev.y;
      if (dx * dx + dy * dy > r2) continue;
      // 얹는다: 자리는 가장 최근 것으로
      const n = (r.times > 0 ? (r.ev.n ?? 0) : 0) + (g.ev.n ?? 0);
      copyEvent(r.ev, g.ev);
      r.ev.n = n;
      r.times += g.times;
      return;
    }
    call(entry, g.ev, g.times);
    if (free) {
      free.entry = entry;
      copyEvent(free.ev, g.ev);
      free.t = time;
      free.times = 0;
    }
  }

  function play(events: readonly FxEvent[], w: WorldView): void {
    api.world = w;
    playStamp++;
    groupCount = 0;
    let skipped = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      const entry = lookup(ev.kind);
      if (!entry.always && !cam.sees(ev.x, ev.y, OFFSCREEN_MARGIN)) {
        skipped++;
        continue;
      }
      if (entry.stamp !== playStamp) {
        entry.stamp = playStamp;
        entry.used = 0;
      }
      if (entry.merge > 0) {
        const r2 = entry.merge * entry.merge;
        let hit = false;
        for (let j = 0; j < groupCount; j++) {
          const g = groups[j]!;
          if (g.entry !== entry) continue;
          const dx = g.ev.x - ev.x;
          const dy = g.ev.y - ev.y;
          if (dx * dx + dy * dy > r2) continue;
          if (ev.n !== undefined) g.ev.n = (g.ev.n ?? 0) + ev.n;
          if (ev.s !== undefined && ev.s > (g.ev.s ?? 0)) g.ev.s = ev.s;
          g.times++;
          hit = true;
          break;
        }
        if (hit) continue;
        if (entry.used >= entry.max) {
          skipped++;
          continue;
        }
        entry.used++;
        let g = groups[groupCount];
        if (!g) {
          g = { entry, ev: blankEvent(), times: 1 };
          groups.push(g);
        }
        g.entry = entry;
        g.times = 1;
        copyEvent(g.ev, ev);
        groupCount++;
      } else {
        if (entry.used >= entry.max) {
          skipped++;
          continue;
        }
        entry.used++;
        call(entry, ev, 1);
      }
    }
    for (let j = 0; j < groupCount; j++) fire(groups[j]!);
    stats.events = events.length;
    stats.skipped = skipped;
  }

  function tick(dt: number): void {
    time += dt;
    decalTokens = Math.min(DECAL_BURST, decalTokens + DECAL_PER_SEC * dt);

    // 단계가 있는 연출. 도는 동안 새로 더해진 것은 다음 프레임부터 돈다
    const n0 = runners.length;
    let i = 0;
    let end = n0;
    while (i < end) {
      const r = runners[i]!;
      r.t += dt;
      let done = false;
      try {
        if (r.once) {
          if (r.t >= r.dur) {
            r.once(api);
            done = true;
          }
        } else if (r.step) {
          const keep = r.step(Math.min(r.t, r.dur), dt, api);
          done = keep === false || r.t >= r.dur;
        }
      } catch (err) {
        done = true;
        if (!warned.has('!run')) {
          warned.add('!run');
          console.error('[fx] 단계 연출이 실패했다', err);
        }
      }
      if (done) {
        // 뒤의 것을 당겨 온다(차례는 지킨다 — 단계 연출은 순서가 뜻이다)
        runners.splice(i, 1);
        end--;
      } else {
        i++;
      }
    }

    // 미뤄 둔 묶음
    for (let j = 0; j < recents.length; j++) {
      const r = recents[j]!;
      if (r.entry === null || time - r.t < r.entry.gap) continue;
      if (r.times > 0) {
        call(r.entry, r.ev, r.times);
        r.t = time;
        r.times = 0;
      } else {
        r.entry = null;
      }
    }

    particles.update(dt);
    numbers.update(dt);
    for (let j = 0; j < edges.length; j++) {
      const e = edges[j]!;
      if (!e.on) continue;
      e.t += dt;
      if (e.t >= e.dur) e.on = false;
    }
    stats.particles = particles.count;
    stats.numbers = numbers.count;
    stats.runners = runners.length;
  }

  /**
   * 가장자리 뜯김: 화면 테두리가 찢긴 종이처럼 안으로 들어왔다가 물러난다.
   * 붉은 물 대신 이것으로 "맞았다"를 알린다 — 맞은 쪽이 가장 깊다.
   */
  function drawEdges(g: CanvasRenderingContext2D, W: number, H: number): void {
    const reduce = opts.settings().reduceFlash;
    const unit = Math.min(W, H);
    const step = Math.max(26, unit * 0.058);
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k]!;
      if (!e.on) continue;
      const t = e.t / e.dur;
      // 단숨에 들어와서 천천히 물러난다(흐려지지 않는다)
      const env = t < 0.14 ? 1 - (1 - t / 0.14) * (1 - t / 0.14) : Math.pow(1 - (t - 0.14) / 0.86, 1.7);
      const depth = unit * 0.13 * e.strength * env * (reduce ? 0.4 : 1);
      if (depth < 1) continue;
      const dir = !Number.isNaN(e.from);
      const fx = dir ? Math.cos(e.from) : 0;
      const fy = dir ? Math.sin(e.from) : 0;
      for (let pass = 0; pass < 2; pass++) {
        const grow = pass === 0 ? Math.max(2, unit * 0.004) : 0;
        g.fillStyle = pass === 0 ? P.black : e.color;
        g.beginPath();
        for (let side = 0; side < 4; side++) {
          // 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽. 바깥 법선과 맞은 쪽이 같을수록 깊다
          const nx = side === 1 ? 1 : side === 3 ? -1 : 0;
          const ny = side === 2 ? 1 : side === 0 ? -1 : 0;
          const wgt = dir ? 0.16 + 0.84 * Math.max(0, nx * fx + ny * fy) : 0.62;
          const len = side & 1 ? H : W;
          const n = Math.ceil(len / step);
          const d = depth * wgt;
          for (let j = 0; j <= n; j++) {
            const along = j === 0 ? 0 : j === n ? len : (j + (hash01(e.seed + side * 977 + j * 13) - 0.5) * 0.7) * (len / n);
            // 이가 들쭉날쭉한 찢김: 깊은 이와 얕은 이가 번갈아 온다
            const tooth = j & 1 ? 0.25 + 0.3 * hash01(e.seed + side * 331 + j * 7) : 0.55 + 0.45 * hash01(e.seed + side * 131 + j * 29);
            const inset = d * tooth + grow;
            let px: number;
            let py: number;
            if (side === 0) {
              px = along;
              py = inset;
            } else if (side === 1) {
              px = W - inset;
              py = along;
            } else if (side === 2) {
              px = W - along;
              py = H - inset;
            } else {
              px = inset;
              py = H - along;
            }
            if (j === 0) {
              // 바깥 모서리에서 시작해 안쪽 톱니를 따라간다
              if (side === 0) g.moveTo(0, 0);
              else if (side === 1) g.moveTo(W, 0);
              else if (side === 2) g.moveTo(W, H);
              else g.moveTo(0, H);
            }
            g.lineTo(px, py);
          }
          if (side === 0) g.lineTo(W, 0);
          else if (side === 1) g.lineTo(W, H);
          else if (side === 2) g.lineTo(0, H);
          else g.lineTo(0, 0);
          g.closePath();
        }
        g.fill();
      }
    }
  }

  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

  const removers = [
    host.addLayer({
      order: LAYER.ENTITIES + 60,
      space: 'screen',
      draw(g, w, _cam, _alpha, dt) {
        const t0 = now();
        api.world = w;
        tick(Math.min(DT_MAX, Math.max(0, dt)));
        g.setTransform(1, 0, 0, 1, 0, 0);
        // 보기 넓히기 동안은 카메라가 가상 캔버스(캔버스 / fit)의 크기를 낸다
        particles.drawLit(g, cam, Math.ceil(cam.screenW * cam.dpr), Math.ceil(cam.screenH * cam.dpr));
        stats.ms = now() - t0;
      },
    }),
    host.addLayer({
      order: LAYER.PROJECTILES + 20,
      space: 'screen',
      draw(g) {
        const t0 = now();
        g.setTransform(1, 0, 0, 1, 0, 0);
        particles.drawGlow(g, cam, Math.ceil(cam.screenW * cam.dpr), Math.ceil(cam.screenH * cam.dpr));
        stats.ms += now() - t0;
      },
    }),
    host.addLayer({
      order: LAYER.MARKERS + 20,
      space: 'screen',
      draw(g, w, _cam, alpha) {
        const t0 = now();
        g.setTransform(1, 0, 0, 1, 0, 0);
        numbers.draw(g, cam, w, alpha);
        stats.ms += now() - t0;
      },
    }),
    host.addLayer({
      order: LAYER.WASH + 40,
      space: 'screen',
      draw(g) {
        const t0 = now();
        g.setTransform(1, 0, 0, 1, 0, 0);
        drawEdges(g, g.canvas.width, g.canvas.height);
        if (pendingFreeze > 0) {
          host.freeze(pendingFreeze);
          pendingFreeze = 0;
        }
        stats.ms += now() - t0;
      },
    }),
  ];

  function clear(): void {
    particles.clear();
    numbers.clear();
    runners.length = 0;
    memory.clear();
    decalCells.clear();
    decalTokens = DECAL_BURST;
    pendingFreeze = 0;
    groupCount = 0;
    for (let i = 0; i < recents.length; i++) recents[i]!.entry = null;
    for (let i = 0; i < edges.length; i++) edges[i]!.on = false;
  }

  return {
    play,
    clear,
    destroy() {
      clear();
      particles.onSplat = null;
      for (const off of removers) off();
      removers.length = 0;
    },
    particles,
    numbers,
    painter,
    stats,
  };
}
