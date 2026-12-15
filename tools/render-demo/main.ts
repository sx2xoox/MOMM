/**
 * 렌더 시연장. http://localhost:5202/tools/render-demo/index.html
 * 게임과 같은 문(createGameRenderer)으로 그린다: 구운 닭, 등록된 리그, 연출 층, HUD 가 전부 실제 것이다.
 *
 * 주소 뒤에 붙이는 값:
 *  ground=yard|alley|hatchery|grove|sunroot   바닥
 *  scene=fight|crowd|zones|calm|cast          장면 (zones = 장판 견줌표, crowd = 빽빽한 무리,
 *                                             cast = 이음매 살피기: 닭·밤손님·연장·아군·소품·줍는 것·탄을 줄 세운다)
 *  chickens= bullets= zones= pickups= props= players=(1..8)   개수
 *  tools=0|8|16  밤손님들이 드는 연장 묶음 · cscale=<배율> 닭의 크기
 *  boss=0|1|<우두머리 id>   dawn=0..1|cycle   seed= w= h=   atx= aty= (-1..1, 장면을 벽 쪽으로 옮긴다)
 *  shape=mix|circle|ring|rect|cone|line   zteam=mix|0|1   zphase=cycle|tele|on
 *  t=<초>&paused=1   그 시각에서 멈춘 장면 (갈무리용)
 *  fx=1   연출을 돌린다: 닭이 맞고 쓰러지고 대장이 넘어가고 울음닭이 운다 (kills=<초당 잡는 수>)
 *  bench=<프레임 수>  프레임 시간을 잰다 (prof=1 이면 층별로)
 *  content=1 실제 콘텐츠를 읽어 닭·우두머리를 쓴다 · biome=<id> 그 경의 분위기 색으로(content=1 과 함께)
 *  ui=0 글자 숨김 · hud=0 HUD 숨김 · light=0 밤의 어둠을 걷어 낸다
 *  bold=1 굵은 탄 · reduce=1 번쩍임 줄이기 · shake=0..1 · uiscale= · objective= · bossslot=1
 */
import '@/styles/fonts.css';
import { groundNames } from '@/render/ground/index';
import { LAYER } from '@/render/index';
import { DT } from '@/sim/types';
import { Director } from './director';
import { createDemo, GROUND_LABEL, num, OBJECTIVES, pick, q, readConfig, type SceneDefaults } from './setup';
import type { DemoScene } from './world';

const scene = pick<DemoScene>('scene', ['fight', 'crowd', 'zones', 'calm', 'cast'], 'fight');
const defaults: Record<DemoScene, SceneDefaults> = {
  fight: { chickens: 120, bullets: 160, zones: 8, pickups: 70, props: 10, players: 2, boss: '1' },
  crowd: { chickens: 200, bullets: 60, zones: 3, pickups: 40, props: 8, players: 2, boss: '0' },
  zones: { chickens: 0, bullets: 0, zones: 14, pickups: 0, props: 0, players: 1, boss: '0' },
  calm: { chickens: 24, bullets: 0, zones: 0, pickups: 30, props: 14, players: 2, boss: '0' },
  cast: { chickens: 32, bullets: 44, zones: 0, pickups: 12, props: 19, players: 8, boss: '0' },
};
const cfg = readConfig(scene, defaults[scene]);

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const nav = document.getElementById('grounds') as HTMLElement;
const showUi = q.get('ui') !== '0';
if (!showUi) {
  readout.style.display = 'none';
  nav.style.display = 'none';
}
for (const name of groundNames()) {
  const a = document.createElement('a');
  const nq = new URLSearchParams(q);
  nq.set('ground', name);
  a.href = `?${nq.toString()}`;
  a.textContent = GROUND_LABEL[name] ?? name;
  if (name === cfg.ground) a.setAttribute('aria-current', 'true');
  nav.appendChild(a);
}

async function main(): Promise<void> {
  let director: Director | null = null;
  const { game, world } = await createDemo(canvas, cfg, () => director?.run ?? null);
  const { renderer, fxApi, hud, bank } = game;

  const withFx = q.get('fx') === '1';
  const benchFrames = num('bench', 0);
  if (withFx) {
    director = new Director(world, renderer.camera, {
      only: new Set((q.get('only') ?? 'kills,leader,crow,player,pickups').split(',')),
      killRate: num('kills', 6),
      objective: pick('objective', OBJECTIVES, cfg.boss !== '0' ? 'boss' : 'purge'),
      bench: benchFrames > 0,
      fxKind: '',
      every: 1.5,
      fixedDawn: q.has('dawn'),
    });
  } else {
    world.combat.objective = pick('objective', OBJECTIVES, 'purge');
  }

  const step = (): void => {
    world.step();
    director?.tick();
    fxApi.play(world.fx, world);
    world.fx.length = 0;
  };

  // 콘솔에서 들여다볼 수 있게
  Object.assign(window, { __game: game, __renderer: renderer, __world: world });
  const fixedT = q.has('t') ? num('t', 0) : null;
  const paused = q.get('paused') === '1';
  if (fixedT !== null) {
    const steps = Math.round(fixedT / DT);
    for (let i = 0; i < steps; i++) {
      step();
      // 마지막 한동안은 그리기도 같이 돌려 카메라·탄 꼬리·잔상이 자리를 잡게 한다
      if (steps - i <= 75) renderer.draw(world, 1, DT);
    }
  }

  // 발밑에 남는 자국 몇 개 (연출을 돌리지 않을 때에도 자국의 생김새를 본다)
  const decalKinds = ['scorch', 'ink', 'feather', 'shell', 'ash', 'crack', 'frost', 'puddle'] as const;
  for (let i = 0; cfg.scene !== 'cast' && i < 16; i++) {
    const a = i * 2.4;
    renderer.decal(Math.cos(a) * (120 + i * 16), Math.sin(a) * (80 + i * 11) + 40, decalKinds[i % decalKinds.length]!, { seed: i + 1 });
  }

  // light=0: 밤의 어둠을 걷어 내고 본다 (바닥 그림을 살필 때)
  if (q.get('light') === '0') {
    const keep = document.createElement('canvas');
    renderer.addLayer({
      order: LAYER.LIGHT - 0.5,
      space: 'screen',
      draw() {
        keep.width = canvas.width;
        keep.height = canvas.height;
        keep.getContext('2d')!.drawImage(canvas, 0, 0);
      },
    });
    renderer.addLayer({
      order: LAYER.LIGHT + 0.25,
      space: 'screen',
      draw(c) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.drawImage(keep, 0, 0);
      },
    });
  }

  // ── 재기 ────────────────────────────────────────────────────────────────
  const profile = q.get('prof') === '1';
  const g = canvas.getContext('2d')!;
  const flush = (): void => {
    g.getImageData(0, 0, 1, 1);
  };
  const LAYER_NAMES: Array<[string, number]> = [
    ['바닥', LAYER.GROUND],
    ['장판', LAYER.ZONES],
    ['그림자', LAYER.SHADOWS],
    ['몸', LAYER.ENTITIES],
    ['입자', LAYER.ENTITIES + 60],
    ['빛', LAYER.LIGHT],
    ['탄', LAYER.PROJECTILES],
    ['불티', LAYER.PROJECTILES + 20],
    ['표식', LAYER.MARKERS],
    ['숫자', LAYER.MARKERS + 20],
    ['물', LAYER.WASH],
    ['가장자리', LAYER.WASH + 40],
    ['HUD', LAYER.HUD],
  ];
  const layerMs = new Map<string, number[]>();
  const layerJs = new Map<string, number[]>();
  let probeLast = 0;
  if (profile) {
    for (const [name, order] of LAYER_NAMES) {
      layerMs.set(name, []);
      layerJs.set(name, []);
      renderer.addLayer({
        order: order + 0.5,
        space: 'screen',
        draw() {
          const js = performance.now();
          flush();
          const now = performance.now();
          layerMs.get(name)!.push(now - probeLast);
          layerJs.get(name)!.push(js - probeLast);
          probeLast = now;
        },
      });
    }
  }

  const jsMs: number[] = [];
  const fullMs: number[] = [];
  const playMs: number[] = [];
  let particlePeak = 0;
  const stat = (xs: number[]): { avg: number; med: number; p95: number; max: number } => {
    if (xs.length === 0) return { avg: 0, med: 0, p95: 0, max: 0 };
    const s = [...xs].sort((a, b) => a - b);
    return {
      avg: s.reduce((a, b) => a + b, 0) / s.length,
      med: s[Math.floor(s.length / 2)]!,
      p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]!,
      max: s[s.length - 1]!,
    };
  };

  let last = performance.now();
  let acc = 0;
  let frame = 0;
  const warmup = 90;
  let benchDone = false;
  const recent: number[] = [];

  function loop(now: number): void {
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    let alpha = 1;
    let dt = real;
    let tPlay = 0;
    if (benchFrames > 0) {
      // 재는 동안은 프레임마다 정확히 한 틱. 연출을 옮기는 시간도 프레임에 넣는다
      world.step();
      director?.tick();
      const p0 = performance.now();
      fxApi.play(world.fx, world);
      tPlay = performance.now() - p0;
      world.fx.length = 0;
      dt = DT;
    } else if (paused) {
      dt = 0;
    } else {
      acc += real;
      let n = 0;
      while (acc >= DT && n < 5) {
        step();
        acc -= DT;
        n++;
      }
      if (n === 5) acc = 0;
      alpha = acc / DT;
    }

    probeLast = performance.now();
    const t0 = probeLast;
    renderer.draw(world, alpha, dt);
    const t1 = performance.now();
    frame++;
    recent.push(t1 - t0);
    if (recent.length > 90) recent.shift();

    if (benchFrames > 0 && !benchDone) {
      flush();
      const t2 = performance.now();
      if (frame > warmup) {
        jsMs.push(t1 - t0 + tPlay);
        fullMs.push(t2 - t0 + tPlay);
        playMs.push(tPlay);
        particlePeak = Math.max(particlePeak, fxApi.stats.particles);
      }
      if (frame >= warmup + benchFrames) {
        benchDone = true;
        const layers: Record<string, number> = {};
        for (const [name, xs] of layerMs) layers[name] = stat(xs.slice(warmup)).med;
        for (const [name, xs] of layerJs) layers[`${name}(js)`] = stat(xs.slice(warmup)).med;
        const result = {
          frames: benchFrames,
          size: [canvas.width, canvas.height],
          dpr: renderer.camera.dpr,
          chickens: world.enemies.length,
          bullets: world.projectiles.length,
          zones: world.zones.length,
          js: stat(jsMs),
          full: stat(fullMs),
          play: stat(playMs),
          layers,
          items: renderer.stats.items,
          lights: renderer.stats.lights,
          particlePeak,
          kills: director?.kills ?? 0,
          groundBakeMs: renderer.stats.groundBakeMs,
          bank: bank.stats(),
        };
        (window as unknown as { __bench: unknown }).__bench = result;
      }
    }

    if (showUi && frame % 20 === 0) {
      const r = stat(recent);
      const bs = bank.stats();
      const lines = [
        `${GROUND_LABEL[cfg.ground] ?? cfg.ground} · ${canvas.width}×${canvas.height} · 닭 ${world.enemies.length} · 탄 ${world.projectiles.length} · 장판 ${world.zones.length}`,
        `그리기 ${r.avg.toFixed(2)} ms (가장 느린 ${r.max.toFixed(2)}) · 몸 ${renderer.stats.items} · 빛 ${renderer.stats.lights}`,
        `연출 ${fxApi.stats.ms.toFixed(2)} ms · 입자 ${fxApi.stats.particles} · HUD ${hud.stats.ms.toFixed(2)} ms`,
        `구운 닭 ${bs.frames}장 ${(bs.bytes / 1048576).toFixed(1)}MB · 탄 ${bs.bullets} · 바닥 굽기 ${renderer.stats.groundBakeMs.toFixed(0)} ms`,
      ];
      if (benchFrames > 0) {
        if (benchDone) {
          const f = stat(fullMs);
          const j = stat(jsMs);
          lines.push(`잰 값(${benchFrames}장): 화면까지 가운데 ${f.med.toFixed(2)} · 95% ${f.p95.toFixed(2)} · 가장 느린 ${f.max.toFixed(2)} ms / 그리기만 ${j.med.toFixed(2)} ms`);
          if (profile) lines.push([...layerMs].map(([n, xs]) => `${n} ${stat(xs.slice(warmup)).med.toFixed(2)}`).join(' · '));
        } else {
          lines.push(`재는 중… ${Math.max(0, frame - warmup)}/${benchFrames}`);
        }
      }
      readout.textContent = lines.join('\n');
    }
    (window as unknown as { __frame: number }).__frame = frame;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

void main();
