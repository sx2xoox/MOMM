import { describe, expect, it } from 'vitest';
import { createProjectileLayer } from '@/render/layers/projectiles';
import type { RigSet, Shared } from '@/render/layers/shared';
import type { Camera } from '@/render/camera';
import { setMuzzleRigs } from '@/render/muzzle';
import { MUZZLE_DIST } from '@/sim/internal';
import type { Player, Projectile, WorldView } from '@/sim/types';

/**
 * 갓 쏜 내 탄은 그림의 연장 끝 쪽으로 당겨 그린다(nudge). 그 당김이 뒤이어 그리는 닭의 탄에 남으면
 * 내가 쏠 때마다 닭의 탄이 옆으로 튄다 — 닭대가리의 침이 새총을 쏠 때마다 몇 픽셀씩 튀던 일.
 */

const rigs = {
  creatures: { guest: { height: 30, hand: { x: 8, y: -13 }, draw() {} } },
  held: { tool: { muzzle: 40, draw() {} } },
  props: {},
  allies: {},
  bossOverlays: {},
  drawChicken() {},
} as unknown as RigSet;

const img = { width: 10, height: 10 };

function shared(): Shared {
  return {
    frame: 1,
    bank: { bullet: () => ({ img, w: 10, h: 10, ax: 5, ay: 5 }) },
    rots: { get: () => ({ img, half: 5 }) },
    shadows: { get: () => img },
  } as unknown as Shared;
}

const cam = {
  view: { x0: -1000, y0: -1000, x1: 1000, y1: 1000 },
  scale: 1,
  tx: 0,
  ty: 0,
  dx: (x: number) => Math.round(x),
  dy: (y: number) => Math.round(y),
} as unknown as Camera;

function shot(id: number, team: 0 | 1, x: number, y: number, angle: number, age: number, defLook: object): Projectile {
  return {
    id,
    team,
    x,
    y,
    px: x,
    py: y,
    z: 0,
    angle,
    age,
    speed: 600,
    radius: 5,
    dead: false,
    ownerId: 0,
    source: { kind: team === 0 ? 'weapon' : 'enemy', id: 'tool' },
    def: { look: defLook },
  } as unknown as Projectile;
}

describe('탄 그리기: 연장 끝 당김', () => {
  it('내가 막 쏜 탄의 당김이 닭의 탄에 묻어나지 않는다', () => {
    setMuzzleRigs(rigs);
    const player = { x: 0, y: 0, aim: 0, facing: 1, radius: 12, downed: false, charId: 'guest', weapon: { defId: 'tool' } } as unknown as Player;
    // 총구에서 막 나온 내 조약돌(한 틱 늙음) — 이것은 연장 끝 쪽으로 당겨 그린다
    const age = 1 / 60;
    const mineLook = { shape: 'stone', trail: 'none' };
    const theirLook = { shape: 'ink', trail: 'none' };
    const pebble = shot(1, 0, MUZZLE_DIST + 600 * age, 0, 0, age, mineLook);
    const ink = shot(2, 1, 300, 120, Math.PI, 0.5, theirLook);
    const world = { projectiles: [pebble, ink], getPlayer: () => player } as unknown as WorldView;

    const layer = createProjectileLayer(shared());
    const drawn: Array<[number, number]> = [];
    const g = {
      setTransform() {},
      drawImage(_i: unknown, x: number, y: number) {
        drawn.push([x + 5, y + 5]);
      },
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    layer.draw(g, world, cam, 1, 1 / 60);
    expect(drawn).toHaveLength(1);
    // 내 탄은 실제로 당겨졌다 (이 시험이 당김을 지나치지 않았음을 확인)
    expect(Math.hypot(drawn[0]![0] - pebble.x, drawn[0]![1] - pebble.y)).toBeGreaterThan(1);

    drawn.length = 0;
    layer.enemy.draw(g, world, cam, 1, 1 / 60);
    expect(drawn).toEqual([[300, 120]]);
    setMuzzleRigs(null);
  });
});
