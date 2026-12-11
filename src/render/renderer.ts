/**
 * 싸움 화면 렌더러. WorldView 를 읽어 그림으로 옮긴다. 월드를 고치지 않는다.
 *
 * 한 프레임: 바닥 → 장판 → 그림자·줍는 것 → 몸들(발 높이 순) → [밤의 어둠과 종이결을 곱한다] → 탄 → 머리 위 표식
 *           → 거짓 새벽의 물·번쩍임. 연출과 HUD 는 addLayer 로 이 사이에 끼운다(순서는 fx/api.ts 의 LAYER).
 *
 * 그림 창고(bank)·리그(rigs)·그림 도구(kit)는 밖에서 넣어 준다.
 */
import { Biomes } from '@/sim/registry';
import type { Arena, WorldView } from '@/sim/types';
import { Camera } from './camera';
import { fitTransforms } from './fitCtx';
import { LAYER, type DecalKind, type DecalOpts, type FxHost, type RenderLayer } from './fx/api';
import { GROUND_AMBIENT, GroundCache, dressOf, type Ambient } from './ground/index';
import { createEntityLayers } from './layers/entities';
import { createMarkerLayer } from './layers/markers';
import { PickupSprites } from './layers/pickups';
import { createProjectileLayer } from './layers/projectiles';
import { Kind, propRigName, Scene, type RenderSettings, type RigSet, type Shared } from './layers/shared';
import { setMuzzleRigs } from './muzzle';
import { FlipCache, idPhase, RotCache, ShadowCache } from './layers/util';
import { createZoneCueLayer } from './layers/zoneCues';
import { dawnWash, drawZones, zoneGlow } from './layers/zones';
import { traceZone, zoneReach } from './layers/zoneShapes';
import { bakeDawnEdge, LightBuffer, lightOf } from './light';
import type { Color } from './look';
import { P } from './palette';
import type { SpriteBank } from './rigs/api';
import type { DrawKit } from './rigs/kit';

export type { RenderSettings, RigSet } from './layers/shared';
export type { RenderLayer, FxHost, DecalKind, DecalOpts } from './fx/api';
export { LAYER } from './fx/api';
export { Camera } from './camera';

export interface BiomeLook {
  /** 바닥 그림 이름 (BiomeDef.ground) */
  ground: string;
  ambient: Ambient;
}

export interface RendererOptions {
  bank: SpriteBank;
  rigs: RigSet;
  kit: DrawKit;
  settings: () => RenderSettings;
  /** 이름표 글꼴 (CSS font-family). 생략하면 화면 기본 글꼴 */
  font?: string;
  /**
   * 그림 배율(기기 픽셀 / 월드 단위)이 달라졌을 때 불린다 — 창 크기나 기기 배율이 바뀐 resize 뒤.
   * 그림 창고는 배율마다 따로 구우므로, 여기서 새 창고를 만들어 setBank 로 넘긴다.
   */
  onScale?: (pixelScale: number) => void;
}

export interface RenderStats {
  /** 마지막 draw 에 걸린 시간(ms, 자바스크립트 쪽) */
  drawMs: number;
  /** 화면에 걸친 몸의 수 */
  items: number;
  /** 빛판에 찍은 빛의 수 */
  lights: number;
  /** 바닥을 굽는 데 걸린 시간(ms) */
  groundBakeMs: number;
}

export interface Renderer extends FxHost {
  /** 창 크기가 바뀌었을 때. DPR 은 2 까지만 쓴다 */
  resize(): void;
  /** alpha = 직전 틱과 현재 틱 사이 보간값 0..1, dt = 지난 프레임 뒤 흐른 실제 시간(초) */
  draw(world: WorldView, alpha: number, dt: number): void;
  readonly camera: Camera;
  /** 층을 끼운다. 돌려준 함수를 부르면 뺀다 */
  addLayer(layer: RenderLayer): () => void;
  /** 싸움터가 바뀔 때: 바닥을 새로 굽는다. 부르지 않아도 draw 가 싸움터가 달라진 것을 알아채고 굽는다 */
  setBiome(biome: BiomeLook, arena: Arena): void;
  /** 히트스톱: seconds 동안 그림을 붙잡아 둔다 */
  freeze(seconds: number): void;
  /**
   * 시선을 끈다: 카메라가 밤손님에서 그 자리 쪽으로 weight(0..1) 만큼 옮겨 간 곳을 따라간다(부드럽게).
   * null 이면 다시 밤손님만 따라간다. 우두머리 등장 쪽지 동안 우두머리를 화면에 넣을 때 쓴다.
   * point.fit 은 보기 넓히기(camera.FIT_MIN..1, 생략하면 1): 판 그림만 그만큼 줄여 더 넓게 보이고, HUD 는 화면 크기 그대로다.
   * null 이면 넓히기도 1 로 돌아간다.
   */
  setFocus(point: { x: number; y: number; fit?: number } | null, weight?: number): void;
  /** 지금 그림이 멈춰 있는가 (게임 루프가 시뮬레이션도 같이 세울 때 본다) */
  readonly frozen: boolean;
  /** 그림 창고를 바꾼다 (배율이 달라졌거나 굵은 탄 설정이 바뀌었을 때) */
  setBank(bank: SpriteBank): void;
  /** 기기 픽셀 / 월드 단위. 그림 창고는 이 배율로 굽는다 (보기 넓히기와 상관없다) */
  readonly pixelScale: number;
  readonly stats: RenderStats;
  destroy(): void;
}

interface Flash {
  color: Color;
  strength: number;
  t: number;
  life: number;
}

const LIGHT_PLAYER = 236;
/** 닭 하나가 제 몸을 비추는 빛: 몸 크기의 몇 배 반지름, 세기 */
const ENEMY_GLOW_R = 1.25;
const ENEMY_GLOW_K = 0.42;
const WARM_LIGHT = '#ffc890';
const COOL_LIGHT = '#a8dcff';
const BULLET_LIGHT_BUDGET = 36;
const XP_LIGHT_BUDGET = 20;

/** 스스로 빛을 내는 소품 */
const PROP_LIGHT: Readonly<Record<string, { r: number; k: number; h: number }>> = {
  deungrong: { r: 140, k: 0.5, h: 30 },
  hwaro: { r: 130, k: 0.5, h: 14 },
  pojangmacha: { r: 150, k: 0.35, h: 30 },
};

/** 빛을 품은 아군 */
const ALLY_LIGHT: Readonly<Record<string, { r: number; k: number }>> = {
  wisp: { r: 120, k: 0.6 },
  banditbul: { r: 110, k: 0.5 },
};

export function createRenderer(canvas: HTMLCanvasElement, opts: RendererOptions): Renderer {
  const g = canvas.getContext('2d', { alpha: false, desynchronized: true })!;
  const camera = new Camera();
  const light = new LightBuffer();
  const ground = new GroundCache();
  const stats: RenderStats = { drawMs: 0, items: 0, lights: 0, groundBakeMs: 0 };
  setMuzzleRigs(opts.rigs);

  const sh: Shared = {
    bank: opts.bank,
    rigs: opts.rigs,
    kit: opts.kit,
    settings: opts.settings,
    time: 0,
    frame: 0,
    canvasW: 1,
    canvasH: 1,
    scene: new Scene(),
    flips: new FlipCache(),
    rots: new RotCache(),
    shadows: new ShadowCache(),
    pickups: new PickupSprites(),
    light,
    ground,
    ambient: GROUND_AMBIENT.yard!,
    font: opts.font ?? "'Pretendard Variable', Pretendard, system-ui, sans-serif",
  };

  let dawnEdge: HTMLCanvasElement | null = null;
  /** 밤손님 둘레 빛의 색 (경의 빛 색에서 빛깔만 빌린 것) */
  let playerGlow = lightOf(GROUND_AMBIENT.yard!.light);
  let sized = false;
  let freezeT = 0;
  /** 시선을 끄는 자리 (setFocus). null 이면 밤손님만 따라간다 */
  let focus: { x: number; y: number } | null = null;
  let focusWeight = 0.5;
  let arenaKey = '';
  let biome: BiomeLook | null = null;
  let arena: Arena | null = null;
  const flashes: Flash[] = [];
  const layers: RenderLayer[] = [];

  const ent = createEntityLayers(sh);
  const projectiles = createProjectileLayer(sh);
  const markers = createMarkerLayer(sh);

  const keyOf = (a: Arena): string => `${a.ground}|${a.seed}|${a.w}|${a.h}`;
  /** 차림(ground/dress)을 살핀 싸움터. 첫 우두머리가 보이면 그 우두머리의 차림을 한 번 깐다 */
  let dressedKey = '';

  function dressGround(world: WorldView): void {
    const id = world.combat.bossId;
    if (dressedKey === arenaKey || !arena || id < 0) return;
    const es = world.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i]!;
      if (e.id !== id) continue;
      dressedKey = arenaKey;
      const paint = dressOf(e.defId);
      if (paint) ground.dress(paint(arena));
      return;
    }
  }

  function rebuildGround(): void {
    if (!biome || !arena) return;
    sh.ambient = biome.ambient;
    playerGlow = lightOf(biome.ambient.light);
    light.setAmbient(biome.ambient);
    ground.build(biome.ground, arena, biome.ambient, camera.bakeScale);
    camera.setBounds(arena.w, arena.h);
  }

  // ── 붙박이 층 ─────────────────────────────────────────────────────────────

  const groundLayer: RenderLayer = {
    order: LAYER.GROUND,
    space: 'screen',
    draw(c, _world, cam) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      // 바닥은 처음 그릴 때 굽는다(차림이 오면 한 번만): 굽는 데 든 시간도 여기서 읽는다
      ground.draw(c, cam, sh.canvasW, sh.canvasH);
      stats.groundBakeMs = ground.bakeMs;
    },
  };

  const zoneLayer: RenderLayer = {
    order: LAYER.ZONES,
    space: 'world',
    draw(c, world, cam) {
      // 밤손님의 장판을 먼저, 닭의 장판을 그 위에 (이어 까는 전조도 여기서 고른다: 빛 층과 가장자리 표시가 읽는다)
      drawZones(c, world.zones, cam, sh.time, sh.settings().reduceFlash);
    },
  };

  const lightLayer: RenderLayer = {
    order: LAYER.LIGHT,
    space: 'screen',
    draw(c, world, cam, alpha, dt) {
      const t = sh.time;
      const plan = ground.plan;
      light.begin(cam, world.combat.dawn);
      if (plan) {
        light.mist(cam, plan.mist, sh.ambient.fog, t);
        const sl = plan.lights;
        for (let i = 0; i < sl.length; i++) {
          const l = sl[i]!;
          if (!cam.sees(l.x, l.y, l.r)) continue;
          const f = l.flicker ? 1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 7.3 + i * 2.7) * Math.sin(t * 3.1 + i)) : 1;
          light.point(l.x, l.y, l.r, l.color, l.strength * f);
        }
      }

      // 장판: 꼴 그대로 바닥이 밝아진다
      const zs = world.zones;
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i]!;
        if (z.dead) continue;
        const gl = zoneGlow(z);
        if (!gl || !cam.sees(z.x, z.y, zoneReach(z.shape))) continue;
        const ring = z.shape.kind === 'ring';
        if (gl.whole > 0) {
          light.shape(WARM_LIGHT, gl.whole, ring, (lg) => {
            lg.translate(z.x, z.y);
            if (z.angle !== 0) lg.rotate(z.angle);
            traceZone(lg, z.shape);
          });
        }
        const fillK = gl.fill;
        light.shape(gl.warm ? WARM_LIGHT : COOL_LIGHT, gl.strength, ring, (lg) => {
          lg.translate(z.x, z.y);
          if (z.angle !== 0) lg.rotate(z.angle);
          traceZone(lg, z.shape, fillK);
        });
      }

      // 몸들: 밤손님의 빛, 울음을 모으는 닭, 우두머리
      const items = sh.scene.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        if (it.kind === Kind.Player) {
          const p = it.ref as WorldView['players'][number];
          // 내 빛이 가장 넓고 밝다: 빛 웅덩이의 한가운데가 곧 내 자리다
          if (p.local) light.point(it.x, it.y, LIGHT_PLAYER, playerGlow, p.downed ? 0.5 : 1);
          else light.point(it.x, it.y, LIGHT_PLAYER * 0.72, playerGlow, p.downed ? 0.35 : 0.8);
        } else if (it.kind === Kind.Enemy) {
          const e = it.ref as WorldView['enemies'][number];
          if (e.crow > 0.02) light.point(it.x, it.y, 60 + e.crow * 80, P.dawn, 0.25 + e.crow * 0.6);
          if (e.boss) light.point(it.x, it.y, e.def.look.size * e.scale * 1.5, '#ffe2c0', 0.4);
          // 닭마다 제 몸만 겨우 비추는 옅은 빛: 빛 밖 어둠에서도 몸이 바닥과 갈린다 (흰 몸과 붉은 볏이 먼저 읽히게)
          else if (!e.dead) {
            const size = e.def.look.size * e.scale;
            light.point(it.x, it.y - size * 0.3, size * ENEMY_GLOW_R, '#ffe2c0', ENEMY_GLOW_K);
          }
        } else if (it.kind === Kind.Ally) {
          const a = it.ref as WorldView['allies'][number];
          const al = ALLY_LIGHT[a.def.rig];
          if (al) light.point(it.x, it.y, al.r, COOL_LIGHT, al.k);
          else light.point(it.x, it.y, 64, COOL_LIGHT, 0.28);
        } else {
          const p = it.ref as WorldView['props'][number];
          const pl = PROP_LIGHT[propRigName(p.defId)];
          if (pl) light.point(p.x, p.y - pl.h, pl.r, WARM_LIGHT, pl.k * (0.9 + 0.1 * Math.sin(t * 6 + p.id)));
        }
      }

      // 빛나는 탄: 많을 때는 고르게 솎는다 (id 로 정해서 깜빡이지 않게)
      const v = cam.view;
      const ps = world.projectiles;
      let glowing = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]!;
        if (!p.dead && (p.def.look.glow ?? 0) > 0.05) glowing++;
      }
      const keep = glowing > BULLET_LIGHT_BUDGET ? BULLET_LIGHT_BUDGET / glowing : 1;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]!;
        if (p.dead) continue;
        const glow = p.def.look.glow ?? 0;
        if (glow <= 0.05) continue;
        if (keep < 1 && idPhase(p.id) > keep) continue;
        const x = p.px + (p.x - p.px) * alpha;
        const y = p.py + (p.y - p.py) * alpha - p.z;
        if (x < v.x0 - 80 || x > v.x1 + 80 || y < v.y0 - 80 || y > v.y1 + 80) continue;
        light.point(x, y, 18 + glow * 36 + p.radius * 1.4, p.team === 1 ? WARM_LIGHT : COOL_LIGHT, 0.3 + glow * 0.55);
      }

      // 줍는 것: 희미하게
      const pk = world.pickups;
      let grains = 0;
      for (let i = 0; i < pk.length; i++) if (!pk[i]!.dead && pk[i]!.kind === 'xp') grains++;
      const keepXp = grains > XP_LIGHT_BUDGET ? XP_LIGHT_BUDGET / grains : 1;
      for (let i = 0; i < pk.length; i++) {
        const p = pk[i]!;
        if (p.dead) continue;
        if (p.x < v.x0 - 50 || p.x > v.x1 + 50 || p.y < v.y0 - 50 || p.y > v.y1 + 50) continue;
        if (p.kind === 'xp') {
          if (keepXp < 1 && idPhase(p.id) > keepXp) continue;
          light.point(p.x, p.y, 20, '#ffe2a0', 0.26);
        } else {
          light.point(p.x, p.y, p.kind === 'coin' ? 26 : 50, '#ffe2a0', p.kind === 'coin' ? 0.24 : 0.4);
        }
      }

      light.drawPulses(dt);
      stats.lights = light.count;
      c.setTransform(1, 0, 0, 1, 0, 0);
      light.composite(c, sh.canvasW, sh.canvasH);
    },
  };

  const washLayer: RenderLayer = {
    order: LAYER.WASH,
    space: 'world',
    draw(c, world, cam, _alpha, dt) {
      const reduce = sh.settings().reduceFlash;
      // 거짓 새벽의 장판: 바닥보다 더 밝게, 넘치게
      const zs = world.zones;
      let any = false;
      for (let i = 0; i < zs.length; i++) {
        const z = zs[i]!;
        if (z.dead || z.visual !== 'dawn' || z.team !== 1 || z.age < z.delay) continue;
        if (!cam.sees(z.x, z.y, zoneReach(z.shape))) continue;
        if (!any) {
          any = true;
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = P.dawn;
        }
        c.save();
        c.translate(z.x, z.y);
        if (z.angle !== 0) c.rotate(z.angle);
        c.globalAlpha = (reduce ? 0.12 : 0.24) * dawnWash(z);
        c.beginPath();
        traceZone(c, z.shape);
        if (z.shape.kind === 'ring') c.fill('evenodd');
        else c.fill();
        c.restore();
      }

      c.setTransform(1, 0, 0, 1, 0, 0);
      // 싸움터 전체의 거짓 새벽: 가장자리에서 누런 빛이 밀려든다
      const dawn = world.combat.dawn;
      if (dawn > 0.02 && dawnEdge) {
        c.globalCompositeOperation = 'lighter';
        const beat = dawn > 0.7 ? 0.06 * Math.sin(sh.time * 9) : 0;
        c.globalAlpha = Math.min(1, Math.pow(dawn, 1.35) * (reduce ? 0.6 : 0.95) + beat);
        // 빛판과 같은 크기로 구워 두고 그대로 키워 얹는다(번진 빛이라 계단이 보이지 않는다)
        c.imageSmoothingEnabled = false;
        c.drawImage(dawnEdge, 0, 0, sh.canvasW, sh.canvasH);
        c.imageSmoothingEnabled = true;
        c.globalAlpha = dawn * 0.09;
        c.fillStyle = P.dawn;
        c.fillRect(0, 0, sh.canvasW, sh.canvasH);
      }
      c.globalCompositeOperation = 'source-over';

      // 번쩍임
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i]!;
        f.t += dt;
        const k = 1 - f.t / f.life;
        if (k <= 0) {
          flashes.splice(i, 1);
          continue;
        }
        c.globalAlpha = Math.min(0.85, f.strength * k * k * (reduce ? 0.3 : 1));
        c.fillStyle = f.color;
        c.fillRect(0, 0, sh.canvasW, sh.canvasH);
      }
      c.globalAlpha = 1;
    },
  };

  function addLayer(layer: RenderLayer): () => void {
    layers.push(layer);
    layers.sort((a, b) => a.order - b.order);
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
    };
  }

  addLayer(groundLayer);
  addLayer(zoneLayer);
  addLayer(ent.shadows);
  addLayer(ent.entities);
  addLayer(lightLayer);
  addLayer(projectiles);
  addLayer(projectiles.enemy);
  addLayer(markers);
  addLayer(washLayer);
  // 화면 밖에서 시작하는 전조의 가장자리 표시 (밤과 번쩍임 위, HUD 아래)
  addLayer(createZoneCueLayer({ reduceFlash: () => sh.settings().reduceFlash }));

  function clearScaleCaches(): void {
    sh.rots.clear();
    sh.shadows.clear();
    sh.pickups.clear();
    ent.reset();
    markers.reset();
    projectiles.reset();
  }

  function resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || window.innerWidth;
    const cssH = canvas.clientHeight || window.innerHeight;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    const before = camera.bakeScale;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const changed = !sized || w !== sh.canvasW || h !== sh.canvasH;
    sh.canvasW = w;
    sh.canvasH = h;
    camera.setViewport(cssW, cssH, dpr);
    if (changed) {
      light.resize(w, h, dpr);
      dawnEdge = bakeDawnEdge(light.canvas.width, light.canvas.height);
    }
    const rescaled = sized && Math.abs(before - camera.bakeScale) > 1e-6;
    if (!sized || rescaled) {
      clearScaleCaches();
      rebuildGround();
    }
    sized = true;
    if (rescaled) opts.onScale?.(camera.bakeScale);
  }

  function setBiome(b: BiomeLook, a: Arena): void {
    if (!sized) resize();
    biome = b;
    arena = a;
    arenaKey = keyOf(a);
    dressedKey = '';
    ground.dress(null);
    ent.reset();
    projectiles.reset();
    light.clearPulses();
    flashes.length = 0;
    rebuildGround();
    camera.cut();
  }

  function draw(world: WorldView, alpha: number, dt: number): void {
    if (!sized) resize();
    if (freezeT > 0) {
      freezeT -= dt;
      if (freezeT > 0) return;
    }
    const t0 = performance.now();

    // 싸움터가 바뀌었는데 알려 주지 않았으면 스스로 굽는다
    const a = world.arena;
    if (keyOf(a) !== arenaKey) {
      const def = Biomes.find(a.biomeId);
      setBiome({ ground: a.ground, ambient: def?.ambient ?? GROUND_AMBIENT[a.ground] ?? GROUND_AMBIENT.yard! }, a);
    }
    dressGround(world);

    sh.time += dt;
    sh.frame++;

    let lp: WorldView['players'][number] | undefined;
    for (let i = 0; i < world.players.length; i++) {
      if (world.players[i]!.local) {
        lp = world.players[i];
        break;
      }
    }
    lp ??= world.players[0];
    if (lp) {
      let x = lp.px + (lp.x - lp.px) * alpha;
      let y = lp.py + (lp.y - lp.py) * alpha;
      if (focus !== null) {
        x += (focus.x - x) * focusWeight;
        y += (focus.y - y) * focusWeight;
      }
      camera.follow(x, y, lp.aim, lp.alive && !lp.downed && focus === null ? lp.aimDist : 0, dt);
    }
    camera.update(dt, sh.settings().shake);

    // 보기 넓히기: 판 그림 층(WASH 아래)은 굽는 배율 그대로 가상 캔버스(캔버스 / fit)에 그리고, 캔버스 변환으로 fit 만큼
    // 줄여 찍는다. 번쩍임 · 가장자리 표시 · HUD(WASH 부터)는 화면 크기 그대로
    const realW = sh.canvasW;
    const realH = sh.canvasH;
    const fit = camera.fit;
    let unfit: (() => void) | null = null;
    if (fit < 1) {
      camera.useFace('bake');
      sh.canvasW = Math.ceil(realW / fit);
      sh.canvasH = Math.ceil(realH / fit);
      unfit = fitTransforms(g, fit);
    }
    light.fitTo(sh.canvasW, sh.canvasH);
    try {
      sh.scene.build(world, camera, alpha);
      stats.items = sh.scene.items.length;
      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i]!;
        if (unfit !== null && layer.order >= LAYER.WASH) {
          unfit();
          unfit = null;
          camera.useFace('screen');
          sh.canvasW = realW;
          sh.canvasH = realH;
        }
        const s = camera.scale;
        if (layer.space === 'world') g.setTransform(s, 0, 0, s, camera.tx, camera.ty);
        else g.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        layer.draw(g, world, camera, alpha, dt);
      }
    } finally {
      if (unfit !== null) unfit();
      camera.useFace('screen');
      sh.canvasW = realW;
      sh.canvasH = realH;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    stats.drawMs = performance.now() - t0;
  }

  return {
    camera,
    stats,
    resize,
    draw,
    addLayer,
    setBiome,
    freeze(seconds: number) {
      freezeT = Math.max(freezeT, seconds);
    },
    setFocus(point, weight = 0.5) {
      focus = point === null ? null : { x: point.x, y: point.y };
      focusWeight = Math.max(0, Math.min(1, weight));
      // 넓히기는 곧장 건다: 시선 감독이 다음 프레임에 읽는 카메라 값(보이는 넓이 · 배율)이 제가 낸 값과 맞게
      camera.setFit(point === null ? 1 : (point.fit ?? 1));
    },
    get frozen() {
      return freezeT > 0;
    },
    setBank(bank: SpriteBank) {
      sh.bank = bank;
      sh.flips.clear();
      sh.rots.clear();
      ent.reset();
      projectiles.reset();
    },
    get pixelScale() {
      if (!sized) resize();
      return camera.bakeScale;
    },
    shake(amount: number) {
      camera.addShake(amount);
    },
    decal(x: number, y: number, kind: DecalKind, o?: DecalOpts) {
      ground.decal(x, y, kind, o);
    },
    flash(color: Color, strength: number, seconds = 0.18) {
      if (flashes.length >= 6) flashes.shift();
      flashes.push({ color, strength, t: 0, life: Math.max(0.03, seconds) });
    },
    lightPulse(x: number, y: number, radius: number, color: Color, strength: number, seconds = 0.25) {
      light.pulse(x, y, radius, color, strength, seconds);
    },
    destroy() {
      layers.length = 0;
      ground.dispose();
      sh.flips.clear();
      clearScaleCaches();
      dawnEdge = null;
    },
  };
}
