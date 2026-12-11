import { describe, expect, it, vi } from 'vitest';
import type { Camera } from '@/render/camera';
import type { FxHost, RenderLayer } from '@/render/fx/api';
import { createFx, defineFx } from '@/render/fx/index';
import { TextPainter } from '@/render/hud/text';
import { Floaters } from '@/render/numbers';
import type { FxEvent, WorldView } from '@/sim/types';

function fakeHost(seen: (x: number, y: number) => boolean = () => true) {
  const layers: RenderLayer[] = [];
  const calls = { shake: 0, freeze: [] as number[], decal: 0, flash: 0, light: 0 };
  const camera = { x: 0, y: 0, scale: 1, dpr: 1, zoom: 1, tx: 0, ty: 0, screenW: 1280, screenH: 720, sees: (x: number, y: number) => seen(x, y) } as unknown as Camera;
  const host: FxHost = {
    camera,
    addLayer(l) {
      layers.push(l);
      return () => void layers.splice(layers.indexOf(l), 1);
    },
    shake: () => void calls.shake++,
    freeze: (s) => void calls.freeze.push(s),
    decal: () => void calls.decal++,
    flash: () => void calls.flash++,
    lightPulse: () => void calls.light++,
  };
  return { host, layers, calls };
}

const settings = { shake: 1, reduceFlash: false, boldBullets: false, damageNumbers: true };
const world = { arena: { w: 2000, h: 1400 }, getEnemy: () => null, getPlayer: () => null } as unknown as WorldView;
const ev = (kind: string, x = 0, y = 0, o: Partial<FxEvent> = {}): FxEvent => ({ kind, x, y, ...o });

describe('연출 장치', () => {
  it('받은 배열을 건드리지 않는다 (소리 쪽도 같은 배열을 읽는다)', () => {
    const { host } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    const events = [ev('kill', 0, 0, { s: 1, c: '#f3ead8', id: 1 }), ev('sfx', 0, 0, { str: 'x' })];
    fx.play(events, world);
    expect(events.length).toBe(2);
    expect(fx.particles.count).toBeGreaterThan(5);
    fx.destroy();
  });

  it('잡으면 깃털이 6~14장쯤 날린다', () => {
    const { host } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    defineFx('test.none', () => {});
    fx.play([ev('feathers', 0, 0, { n: 0 })], world);
    const before = fx.particles.count;
    fx.play([ev('kill', 0, 0, { s: 1, c: '#b5713a', id: 3 })], world);
    // 깃털 6~14 + 볏 조각 0~1 + 먹방울 2 + 별 1
    const made = fx.particles.count - before;
    expect(made).toBeGreaterThanOrEqual(6 + 3);
    expect(made).toBeLessThanOrEqual(14 + 4);
    fx.destroy();
  });

  it('한 자리에서 겹친 일은 하나로 합쳐지고, 값은 더해진다', () => {
    const { host } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    const seen: Array<{ n: number; times: number }> = [];
    defineFx('test.merge', (e, _fx, times) => void seen.push({ n: e.n ?? 0, times }), { merge: 40 });
    fx.play([ev('test.merge', 0, 0, { n: 2 }), ev('test.merge', 10, 5, { n: 3 }), ev('test.merge', 12, 0, { n: 1 }), ev('test.merge', 500, 0, { n: 7 })], world);
    expect(seen).toEqual([
      { n: 6, times: 3 },
      { n: 7, times: 1 },
    ]);
    fx.destroy();
  });

  it('한 프레임 한도를 넘는 일은 버린다', () => {
    const { host } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    let n = 0;
    defineFx('test.max', () => void n++, { max: 3 });
    fx.play(Array.from({ length: 10 }, (_, i) => ev('test.max', i * 100, 0)), world);
    expect(n).toBe(3);
    expect(fx.stats.skipped).toBe(7);
    fx.play([ev('test.max')], world);
    expect(n).toBe(4);
    fx.destroy();
  });

  it('화면 밖의 일은 건너뛰되, always 인 연출은 그린다', () => {
    const { host } = fakeHost((x) => Math.abs(x) < 800);
    const fx = createFx(host, { settings: () => settings });
    let near = 0;
    let far = 0;
    defineFx('test.near', () => void near++);
    defineFx('test.far', () => void far++, { always: true });
    fx.play([ev('test.near', 5000, 0), ev('test.far', 5000, 0), ev('test.near', 10, 0)], world);
    expect(near).toBe(1);
    expect(far).toBe(1);
    fx.destroy();
  });

  it('이름을 모르는 연출은 한 번만 알리고 작은 먼지로 대신한다', () => {
    const { host } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fx.play([ev('test.unknownKind', 0, 0)], world);
    fx.play([ev('test.unknownKind', 300, 0)], world);
    const told = warn.mock.calls.filter((c) => String(c[0]).includes('test.unknownKind')).length;
    expect(told).toBeLessThanOrEqual(1);
    expect(fx.particles.count).toBeGreaterThan(0);
    warn.mockRestore();
    fx.destroy();
  });

  it('바닥 자국은 한꺼번에 몰려도 정해진 만큼만 찍힌다', () => {
    const { host, calls } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    let ok = 0;
    defineFx('test.decal', (e, f) => {
      if (f.decal(e.x, e.y, 'ink', { size: 8 })) ok++;
    }, { max: 500 });
    // 같은 자리에 200번: 한 칸 한도에 걸린다
    fx.play(Array.from({ length: 200 }, () => ev('test.decal', 10, 10)), world);
    expect(ok).toBeLessThanOrEqual(2);
    // 넓게 흩어서 200번: 한꺼번에 찍는 수에 걸린다
    fx.play(Array.from({ length: 200 }, (_, i) => ev('test.decal', (i % 20) * 70, Math.floor(i / 20) * 70 + 300)), world);
    expect(calls.decal).toBe(ok);
    expect(ok).toBeLessThanOrEqual(14);
    fx.destroy();
  });

  it("'explode' 는 그을음을 남기고, n: 0 이면 남기지 않는다 (잦은 작은 터짐)", () => {
    const { host, calls } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    fx.play([ev('explode', 100, 100, { s: 60 })], world);
    expect(calls.decal).toBe(1);
    fx.play([ev('explode', 600, 400, { s: 60, n: 0 })], world);
    expect(calls.decal).toBe(1);
    expect(fx.particles.count).toBeGreaterThan(10);
    fx.destroy();
  });

  it('히트스톱은 그 프레임을 다 그린 뒤에 걸리고, 잇달아 불러도 쌓이지 않는다', () => {
    const { host, layers, calls } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    defineFx('test.freeze', (_e, f) => f.freeze(0.07), { max: 50 });
    fx.play([ev('test.freeze'), ev('test.freeze'), ev('test.freeze')], world);
    expect(calls.freeze).toEqual([]);
    const g = { setTransform() {}, canvas: { width: 1280, height: 720 }, fillStyle: '', beginPath() {}, fill() {} } as unknown as CanvasRenderingContext2D;
    const sorted = [...layers].sort((a, b) => a.order - b.order);
    // 입자 층은 캔버스가 있어야 그리므로 가장자리 층(마지막)만 돌린다
    sorted[sorted.length - 1]!.draw(g, world, host.camera, 1, 1 / 60);
    expect(calls.freeze).toEqual([0.07]);
    fx.destroy();
  });

  it('피해 숫자를 끄면 숫자가 뜨지 않는다', () => {
    const { host } = fakeHost();
    const off = { ...settings, damageNumbers: false };
    const fx = createFx(host, { settings: () => off });
    fx.play([ev('hit', 0, 0, { n: 12, id: 4 }), ev('crit', 30, 0, { n: 40, id: 5 })], world);
    fx.numbers.update(1 / 60);
    expect(fx.numbers.count).toBe(0);
    fx.destroy();
  });

  it('destroy 는 끼운 층을 전부 뺀다', () => {
    const { host, layers } = fakeHost();
    const fx = createFx(host, { settings: () => settings });
    expect(layers.length).toBe(4);
    fx.destroy();
    expect(layers.length).toBe(0);
  });
});

describe('떠오르는 숫자', () => {
  it('같은 닭을 잇달아 맞히면 한 숫자에 모인다', () => {
    const f = new Floaters(new TextPainter());
    f.number(0, 0, 10, 'hit', 7);
    f.number(2, 0, 5, 'hit', 7);
    f.number(0, 0, 8, 'hit', 8);
    f.update(1 / 60);
    expect(f.count).toBe(2);
  });

  it('한참 뒤에 맞히면 새 숫자가 뜬다', () => {
    const f = new Floaters(new TextPainter());
    f.number(0, 0, 10, 'hit', 7);
    for (let i = 0; i < 30; i++) f.update(1 / 60);
    f.number(0, 0, 10, 'hit', 7);
    f.update(1 / 60);
    expect(f.count).toBe(2);
  });

  it('숫자가 아무리 몰려도 자리 수를 넘지 않는다', () => {
    const f = new Floaters(new TextPainter());
    for (let i = 0; i < 1000; i++) f.number(i, 0, 3, i % 9 === 0 ? 'crit' : 'hit', i);
    f.update(1 / 60);
    expect(f.count).toBeLessThanOrEqual(128);
    for (let i = 0; i < 120; i++) f.update(1 / 60);
    expect(f.count).toBe(0);
  });

  it('1 에 못 미치는 값은 띄우지 않는다', () => {
    const f = new Floaters(new TextPainter());
    f.number(0, 0, 0.2, 'hit', 1);
    f.update(1 / 60);
    expect(f.count).toBe(0);
  });
});
