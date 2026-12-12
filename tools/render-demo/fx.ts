/**
 * 연출과 HUD 시연장. http://localhost:5202/tools/render-demo/fx.html
 *
 * 닭이 저절로 맞고 쓰러지고, 대장이 넘어가고, 울음닭이 울고, 밤손님이 맞는다 — 연출을 실제 장면 위에서 본다.
 *
 * 주소 뒤에 붙이는 값:
 *  ground= seed= chickens= bullets= players=(1..8, 동료 표를 보려면 2 이상)   장면 (render-demo 와 같다)
 *  kills=<초당 잡는 수>   only=kills,leader,crow,player,pickups 가운데 켤 것만 (기본은 전부, none 이면 아무것도)
 *  fx=<연출 이름>   그 연출 하나를 되풀이해서 본다 (아래 목록을 눌러도 된다). every=<초>
 *  objective=purge|survive|silence|hunt|boss   uiscale=0.85..1.3   timer=1   hud=0   ui=0
 *  bossslot=1 (boss=1 과 함께)   우두머리 체력바가 들어갈 자리를 점선으로 본다
 *  reduce=1 번쩍임 줄이기 · numbers=0 피해 숫자 끄기 · shake=0..1
 *  bench=1   연출이 몰리는 프레임을 잰다 (2초 동안 200마리)
 *  manual=1  스스로 돌지 않는다. 콘솔에서 __advance(프레임 수) 로 넘긴다 (갈무리용)
 */
import '@/styles/fonts.css';
import { fxKinds } from '@/render/index';
import { CORE_FX, DT, type Enemy } from '@/sim/types';
import { Director, rnd } from './director';
import { createDemo, num, OBJECTIVES, pick, q, readConfig } from './setup';

const cfg = readConfig(q.get('scene') === 'crowd' ? 'crowd' : 'fight', { chickens: 150, bullets: 50, zones: 0, pickups: 30, props: 8, players: 1, boss: '0' });

const fxKind = q.get('fx') ?? '';
const bench = q.get('bench') === '1';
const manual = q.get('manual') === '1';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const nav = document.getElementById('kinds') as HTMLElement;
if (q.get('ui') === '0') {
  readout.style.display = 'none';
  nav.style.display = 'none';
}

async function main(): Promise<void> {
  let director: Director | null = null;
  const { game, world } = await createDemo(canvas, cfg, () => director?.run ?? null);
  const { renderer, hud } = game;
  const fx = game.fxApi;
  const me = world.players[0]!;
  me.shield = 18;
  director = new Director(world, renderer.camera, {
    only: new Set((q.get('only') ?? (fxKind ? 'none' : 'kills,leader,crow,player,pickups')).split(',')),
    killRate: num('kills', 6),
    objective: pick('objective', OBJECTIVES, 'purge'),
    bench,
    fxKind,
    every: num('every', 1.5),
    fixedDawn: q.has('dawn'),
  });
  const dir = director;

  // 연출 목록: 누르면 그 연출만 되풀이한다
  for (const name of [...CORE_FX].filter((k) => k !== 'sfx')) {
    const a = document.createElement('a');
    const nq = new URLSearchParams(q);
    nq.set('fx', name);
    a.href = `?${nq.toString()}`;
    a.textContent = name;
    if (name === fxKind) a.setAttribute('aria-current', 'true');
    nav.appendChild(a);
  }

  const step = (): void => {
    world.step();
    dir.tick();
    fx.play(world.fx, world);
    world.fx.length = 0;
  };

  // 정해진 시각까지 미리 돌린다
  const pre = Math.round(num('t', 0) / DT);
  for (let i = 0; i < pre; i++) {
    step();
    if (pre - i <= 90) renderer.draw(world, 1, DT);
  }

  const probe = canvas.getContext('2d')!;
  const flush = (): void => void probe.getImageData(0, 0, 1, 1);
  const med = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)]! : 0;
  };
  const p95 = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]! : 0;
  };

  let frame = 0;
  let last = performance.now();
  let acc = 0;
  const recent: number[] = [];

  /** 한 프레임을 정확히 한 틱으로 넘긴다 */
  const advance = (n = 1): number => {
    for (let i = 0; i < n; i++) {
      step();
      renderer.draw(world, 1, DT);
      frame++;
    }
    return frame;
  };

  // 재기: 평소 120프레임, 그다음 120프레임(2초) 동안 200마리를 잡는다
  const WARM = 90;
  const SPAN = 120;
  const phases: Record<'calm' | 'heavy', { js: number[]; full: number[]; fx: number[]; hud: number[]; peak: number }> = {
    calm: { js: [], full: [], fx: [], hud: [], peak: 0 },
    heavy: { js: [], full: [], fx: [], hud: [], peak: 0 },
  };
  let benchKills = 0;

  function benchFrame(): boolean {
    const f = frame - WARM;
    const heavy = f >= SPAN && f < SPAN * 2;
    world.step();
    dir.tick();
    if (heavy) {
      const want = Math.round(((f - SPAN + 1) / SPAN) * 200);
      while (benchKills < want) {
        benchKills++;
        const es = world.enemies;
        let e: Enemy | undefined;
        for (let tries = 0; tries < 60 && !e; tries++) {
          const c = es[Math.floor(rnd() * es.length)];
          if (c && !c.dead && !c.boss && renderer.camera.sees(c.x, c.y, -20)) e = c;
        }
        if (e) dir.killOne(e, benchKills % 25 === 0);
      }
    }
    const t0 = performance.now();
    fx.play(world.fx, world);
    world.fx.length = 0;
    const tPlay = performance.now() - t0;
    renderer.draw(world, 1, DT);
    const t1 = performance.now();
    flush();
    const t2 = performance.now();
    frame++;
    if (f >= 0 && f < SPAN * 2) {
      const ph = phases[heavy ? 'heavy' : 'calm'];
      ph.js.push(t1 - t0);
      ph.full.push(t2 - t0);
      ph.fx.push(fx.stats.ms + tPlay);
      ph.hud.push(hud.stats.ms);
      ph.peak = Math.max(ph.peak, fx.stats.particles);
    }
    return f >= SPAN * 2 + 30;
  }

  const report = (): Record<string, number> => {
    const r: Record<string, number> = { kills: benchKills, dpr: renderer.camera.dpr, w: canvas.width, h: canvas.height };
    for (const name of ['calm', 'heavy'] as const) {
      const ph = phases[name];
      r[`${name}.js.med`] = +med(ph.js).toFixed(2);
      r[`${name}.js.p95`] = +p95(ph.js).toFixed(2);
      r[`${name}.js.max`] = +Math.max(0, ...ph.js).toFixed(2);
      r[`${name}.full.med`] = +med(ph.full).toFixed(2);
      r[`${name}.full.p95`] = +p95(ph.full).toFixed(2);
      r[`${name}.fx.med`] = +med(ph.fx).toFixed(2);
      r[`${name}.fx.p95`] = +p95(ph.fx).toFixed(2);
      r[`${name}.fx.max`] = +Math.max(0, ...ph.fx).toFixed(2);
      r[`${name}.hud.med`] = +med(ph.hud).toFixed(2);
      r[`${name}.particles.peak`] = ph.peak;
    }
    return r;
  };

  Object.assign(window, { __demo: { world, fx, hud, renderer, director: dir, game }, __advance: advance, __frame: 0 });

  function loop(now: number): void {
    if (bench) {
      if (benchFrame()) {
        const r = report();
        Object.assign(window, { __bench: r });
        readout.textContent = Object.entries(r)
          .map(([k, v]) => `${k} ${v}`)
          .join('\n');
        return;
      }
      (window as unknown as { __frame: number }).__frame = frame;
      requestAnimationFrame(loop);
      return;
    }
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += real;
    let n = 0;
    while (acc >= DT && n < 5) {
      step();
      acc -= DT;
      n++;
    }
    if (n === 5) acc = 0;
    const t0 = performance.now();
    renderer.draw(world, acc / DT, real);
    recent.push(performance.now() - t0);
    if (recent.length > 90) recent.shift();
    frame++;
    if (frame % 15 === 0 && readout.style.display !== 'none') {
      readout.textContent = [
        `그리기 ${med(recent).toFixed(2)} ms · 연출 ${fx.stats.ms.toFixed(2)} ms · HUD ${hud.stats.ms.toFixed(2)} ms`,
        `입자 ${fx.stats.particles} · 숫자 ${fx.stats.numbers} · 잡은 닭 ${dir.kills}`,
        `등록된 연출 ${fxKinds().length}${fxKind ? ` · 보는 중: ${fxKind}` : ''}`,
      ].join('\n');
    }
    (window as unknown as { __frame: number }).__frame = frame;
    requestAnimationFrame(loop);
  }

  if (manual) {
    advance(2);
    (window as unknown as { __frame: number }).__frame = 100;
  } else {
    requestAnimationFrame(loop);
  }
}

void main();
