/**
 * 렌더 시연장. http://localhost:5202/tools/render-demo/index.html
 *
 * 주소 뒤에 붙이는 값:
 *  ground=yard|alley|hatchery|grove|sunroot   바닥
 *  scene=fight|crowd|zones|calm               장면 (zones = 장판 견줌표, crowd = 빽빽한 무리)
 *  chickens= bullets= zones= pickups= props= players=   개수
 *  boss=0|1|<우두머리 id>   dawn=0..1|cycle   seed= w= h=   atx= aty= (-1..1, 장면을 벽 쪽으로 옮긴다)
 *  shape=mix|circle|ring|rect|cone|line   zteam=mix|0|1   zphase=cycle|tele|on
 *  t=<초>&paused=1   그 시각에서 멈춘 장면 (갈무리용)
 *  bench=<프레임 수>  프레임 시간을 잰다 (prof=1 이면 층별로)
 *  stub=1 임시 그림으로 · content=1 실제 콘텐츠를 읽어 닭·우두머리를 쓴다 · biome=<id> 그 경의 분위기 색으로(content=1 과 함께) · ui=0 글자 숨김
 *  bold=1 굵은 탄 · reduce=1 번쩍임 줄이기 · shake=0..1
 */
import 'pretendard/dist/web/variable/pretendardvariable.css';
import { groundNames } from '@/render/ground/index';
import { createRenderer, LAYER, type RenderSettings, type RigSet } from '@/render/renderer';
import type { AllyRig, BossOverlayRig, CreatureRig, HeldRig, PropRig, SpriteBank } from '@/render/rigs/api';
import { drawChicken } from '@/render/rigs/chicken';
import { kit } from '@/render/rigs/kit';
import { DT } from '@/sim/types';
import { createLocalBank, stubBullet, stubChicken } from './stubs';
import { DemoWorld, type DemoConfig, type DemoScene } from './world';

// 아직 없을 수도 있는 이웃 파일들: 있으면 쓰고 없으면 임시 그림으로 돈다
type BankFactory = (ratio: number, opts?: { boldBullets?: boolean }) => SpriteBank;
const bakeMods = import.meta.glob<{ createSpriteBank?: BankFactory }>('/src/render/bake.ts');
const bulletMods = import.meta.glob<{ drawBullet?: typeof stubBullet }>('/src/render/bullets.ts');
interface RigIndex {
  creatureRigs: Record<string, CreatureRig>;
  heldRigs: Record<string, HeldRig>;
  propRigs: Record<string, PropRig>;
  allyRigs: Record<string, AllyRig>;
  bossOverlays: Record<string, BossOverlayRig>;
}
const rigMods = import.meta.glob<Partial<RigIndex>>('/src/render/rigs/index.ts');
const contentMods = import.meta.glob('/src/content/index.ts');

async function optional<T>(mods: Record<string, () => Promise<T>>): Promise<T | null> {
  const load = Object.values(mods)[0];
  if (!load) return null;
  try {
    return await load();
  } catch (err) {
    console.warn('[render-demo] 읽지 못한 파일이 있다. 임시 그림으로 대신한다.', err);
    return null;
  }
}

const q = new URLSearchParams(location.search);
const num = (key: string, fallback: number): number => {
  const v = q.get(key);
  if (v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  const v = q.get(key);
  return v !== null && (options as readonly string[]).includes(v) ? (v as T) : fallback;
};

const scene = pick<DemoScene>('scene', ['fight', 'crowd', 'zones', 'calm'], 'fight');
const defaults: Record<DemoScene, { chickens: number; bullets: number; zones: number; pickups: number; props: number }> = {
  fight: { chickens: 120, bullets: 160, zones: 8, pickups: 70, props: 10 },
  crowd: { chickens: 200, bullets: 60, zones: 3, pickups: 40, props: 8 },
  zones: { chickens: 0, bullets: 0, zones: 14, pickups: 0, props: 0 },
  calm: { chickens: 24, bullets: 0, zones: 0, pickups: 30, props: 14 },
};
const d = defaults[scene];
const ground = pick('ground', groundNames(), 'yard');
const zteamRaw = q.get('zteam');
const cfg: DemoConfig = {
  ground,
  seed: num('seed', 7),
  w: num('w', 2200),
  h: num('h', 1500),
  scene,
  chickens: num('chickens', d.chickens),
  bullets: num('bullets', d.bullets),
  zones: num('zones', d.zones),
  pickups: num('pickups', d.pickups),
  props: num('props', d.props),
  players: num('players', scene === 'zones' ? 1 : 2),
  boss: q.get('boss') ?? (scene === 'fight' ? '1' : '0'),
  dawn: q.get('dawn') === 'cycle' ? -1 : num('dawn', 0),
  shape: pick('shape', ['mix', 'circle', 'ring', 'rect', 'cone', 'line'], 'mix'),
  zteam: zteamRaw === '0' ? 0 : zteamRaw === '1' ? 1 : 'mix',
  zphase: pick('zphase', ['cycle', 'tele', 'on'], 'cycle'),
  realEnemies: q.get('content') === '1',
  biome: q.get('biome') ?? '',
  atX: Math.max(-1, Math.min(1, num('atx', 0))),
  atY: Math.max(-1, Math.min(1, num('aty', 0))),
};

const settings: RenderSettings = {
  shake: num('shake', 1),
  reduceFlash: q.get('reduce') === '1',
  boldBullets: q.get('bold') === '1',
  damageNumbers: true,
};

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const nav = document.getElementById('grounds') as HTMLElement;
const showUi = q.get('ui') !== '0';
if (!showUi) {
  readout.style.display = 'none';
  nav.style.display = 'none';
}
const GROUND_LABEL: Record<string, string> = { yard: '닭장 마을', alley: '통닭 골목', hatchery: '알무덤', grove: '계림', sunroot: '부상' };
for (const name of groundNames()) {
  const a = document.createElement('a');
  const nq = new URLSearchParams(q);
  nq.set('ground', name);
  a.href = `?${nq.toString()}`;
  a.textContent = GROUND_LABEL[name] ?? name;
  if (name === ground) a.setAttribute('aria-current', 'true');
  nav.appendChild(a);
}

async function main(): Promise<void> {
  const useStub = q.get('stub') === '1';
  const bake = useStub ? null : await optional(bakeMods);
  const bullets = useStub ? null : await optional(bulletMods);
  const rigIndex = await optional(rigMods);
  if (cfg.realEnemies) await optional(contentMods);

  const chicken = useStub ? stubChicken : drawChicken;
  const rigs: RigSet = {
    creatures: rigIndex?.creatureRigs ?? {},
    held: rigIndex?.heldRigs ?? {},
    props: rigIndex?.propRigs ?? {},
    allies: rigIndex?.allyRigs ?? {},
    bossOverlays: rigIndex?.bossOverlays ?? {},
    drawChicken: chicken,
  };
  const makeBank = (ratio: number): SpriteBank =>
    bake?.createSpriteBank ? bake.createSpriteBank(ratio, { boldBullets: settings.boldBullets }) : createLocalBank(ratio, chicken, bullets?.drawBullet ?? stubBullet);

  await document.fonts.ready;
  const renderer = createRenderer(canvas, { bank: createLocalBank(1, chicken, stubBullet), rigs, kit, settings: () => settings });
  let bankScale = renderer.pixelScale;
  renderer.setBank(makeBank(bankScale));
  window.addEventListener('resize', () => {
    renderer.resize();
    if (Math.abs(renderer.pixelScale - bankScale) > 1e-6) {
      bankScale = renderer.pixelScale;
      renderer.setBank(makeBank(bankScale));
    }
  });

  const world = new DemoWorld(cfg);
  // 콘솔에서 들여다볼 수 있게
  Object.assign(window, { __renderer: renderer, __world: world });
  const fixedT = q.has('t') ? num('t', 0) : null;
  const paused = q.get('paused') === '1';
  if (fixedT !== null) {
    const steps = Math.round(fixedT / DT);
    for (let i = 0; i < steps; i++) {
      world.step();
      // 마지막 한동안은 그리기도 같이 돌려 카메라·탄 꼬리·잔상이 자리를 잡게 한다
      if (steps - i <= 75) renderer.draw(world, 1, DT);
    }
  }

  // 발밑에 남는 자국 몇 개 (연출 쪽이 하는 일을 흉내 낸다)
  const decalKinds = ['scorch', 'ink', 'feather', 'shell', 'ash', 'crack', 'frost', 'puddle'] as const;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    renderer.decal(Math.cos(a) * (120 + i * 16), Math.sin(a) * (80 + i * 11) + 40, decalKinds[i % decalKinds.length]!, { seed: i + 1 });
  }

  // light=0: 밤의 어둠을 걷어 내고 본다 (바닥 그림을 살필 때)
  if (q.get('light') === '0') {
    const keep = document.createElement('canvas');
    renderer.addLayer({
      order: LAYER.LIGHT - 0.5,
      space: 'screen',
      draw(c) {
        keep.width = canvas.width;
        keep.height = canvas.height;
        keep.getContext('2d')!.drawImage(canvas, 0, 0);
        void c;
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
  const benchFrames = num('bench', 0);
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
    ['빛', LAYER.LIGHT],
    ['탄', LAYER.PROJECTILES],
    ['표식', LAYER.MARKERS],
    ['물', LAYER.WASH],
    ['종이결', LAYER.GRAIN],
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
    if (benchFrames > 0) {
      // 재는 동안은 프레임마다 정확히 한 틱
      world.step();
      dt = DT;
    } else if (paused) {
      dt = 0;
    } else {
      acc += real;
      let n = 0;
      while (acc >= DT && n < 5) {
        world.step();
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
        jsMs.push(t1 - t0);
        fullMs.push(t2 - t0);
      }
      if (frame >= warmup + benchFrames) {
        benchDone = true;
        const layers: Record<string, number> = {};
        for (const [name, xs] of layerMs) layers[name] = stat(xs.slice(warmup)).med;
        for (const [name, xs] of layerJs) layers[`${name}(js)`] = stat(xs.slice(warmup)).med;
        const result = {
          frames: benchFrames,
          size: [canvas.width, canvas.height],
          chickens: world.enemies.length,
          bullets: world.projectiles.length,
          zones: world.zones.length,
          js: stat(jsMs),
          full: stat(fullMs),
          layers,
          items: renderer.stats.items,
          lights: renderer.stats.lights,
          groundBakeMs: renderer.stats.groundBakeMs,
        };
        (window as unknown as { __bench: unknown }).__bench = result;
      }
    }

    if (showUi && frame % 20 === 0) {
      const r = stat(recent);
      const lines = [
        `${GROUND_LABEL[ground] ?? ground} · ${canvas.width}×${canvas.height} · 닭 ${world.enemies.length} · 탄 ${world.projectiles.length} · 장판 ${world.zones.length}`,
        `그리기 ${r.avg.toFixed(2)} ms (가장 느린 ${r.max.toFixed(2)}) · 몸 ${renderer.stats.items} · 빛 ${renderer.stats.lights}`,
        `바닥 굽기 ${renderer.stats.groundBakeMs.toFixed(0)} ms · ${bake?.createSpriteBank && !useStub ? '구운 그림' : '임시 그림'} · ${rigIndex ? '리그 있음' : '리그 없음(대신 그림)'}`,
      ];
      if (benchFrames > 0) {
        if (benchDone) {
          const f = stat(fullMs);
          const j = stat(jsMs);
          lines.push(`잰 값(${benchFrames}장): 화면까지 가운데 ${f.med.toFixed(2)} · 95% ${f.p95.toFixed(2)} ms / 그리기만 ${j.med.toFixed(2)} ms`);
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
