/**
 * 렌더 시연장의 임시 그림. 진짜 리그·그림 창고(src/render/bake.ts 등)가 아직 없을 때만 쓴다.
 * 게임에는 들어가지 않는다 — 렌더러를 혼자서도 돌려 볼 수 있게 하는 도구다.
 */
import { TAU } from '@/core/math';
import type { Anim, BulletLook, ChickenLook, ChickenPose } from '@/render/look';
import { mix, P } from '@/render/palette';
import type { G, SpriteBank, SpriteFrame } from '@/render/rigs/api';

export type DrawChicken = (g: G, look: ChickenLook, pose: ChickenPose) => void;
export type DrawBullet = (g: G, look: BulletLook, team: 0 | 1, radius: number) => void;

/** 달걀꼴 몸에 원 머리 — 꼴만 흉내 낸 닭 */
export const stubChicken: DrawChicken = (g, look, pose) => {
  const s = look.size;
  const flash = pose.flash ?? 0;
  const body = flash > 0 ? mix(look.palette.body, P.white, flash) : look.palette.body;
  const shade = flash > 0 ? body : mix(look.palette.body, P.ink, 0.28);
  const step = pose.anim === 'walk' ? Math.sin(pose.t * 14) : 0;
  const crouch = pose.anim === 'windup' ? 0.82 : pose.anim === 'hurt' ? 0.9 : 1;
  const bob = pose.anim === 'idle' ? Math.sin(pose.t * 3) * 0.02 * s : Math.abs(step) * 0.04 * s;
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = P.ink;
  const lw = Math.max(1.4, s * 0.06);
  if (look.body !== 'ghost' && look.body !== 'head') {
    g.strokeStyle = look.palette.leg ?? P.leg;
    g.lineWidth = lw * 1.3;
    g.beginPath();
    g.moveTo(-s * 0.08, -s * 0.3);
    g.lineTo(-s * 0.08 + step * s * 0.1, 0);
    g.moveTo(s * 0.08, -s * 0.3);
    g.lineTo(s * 0.08 - step * s * 0.1, 0);
    g.stroke();
  }
  g.translate(0, -bob);
  g.scale(1, crouch);
  const by = -s * 0.5;
  const path = (): void => {
    g.beginPath();
    g.ellipse(0, by, s * 0.36, s * 0.3, -0.2, 0, TAU);
  };
  path();
  g.strokeStyle = ink;
  g.lineWidth = lw * 2;
  g.stroke();
  g.fillStyle = body;
  g.fill();
  g.fillStyle = shade;
  g.beginPath();
  g.ellipse(-s * 0.06, by + s * 0.06, s * 0.26, s * 0.2, -0.2, 0, Math.PI);
  g.fill();
  if (look.body !== 'roast' && look.body !== 'egg' && look.body !== 'feet') {
    const hx = s * 0.3;
    const hy = -s * (pose.anim === 'crow' ? 0.95 : 0.84);
    g.beginPath();
    g.arc(hx, hy, s * 0.15, 0, TAU);
    g.strokeStyle = ink;
    g.lineWidth = lw * 2;
    g.stroke();
    g.fillStyle = body;
    g.fill();
    if ((look.comb ?? 'none') !== 'none') {
      g.fillStyle = flash > 0 ? body : (look.palette.comb ?? P.comb);
      g.beginPath();
      g.arc(hx - s * 0.02, hy - s * 0.16, s * 0.08, 0, TAU);
      g.arc(hx + s * 0.07, hy - s * 0.14, s * 0.06, 0, TAU);
      g.fill();
    }
    g.fillStyle = look.palette.beak ?? P.beak;
    g.beginPath();
    g.moveTo(hx + s * 0.13, hy - s * 0.03);
    g.lineTo(hx + s * 0.28, hy + s * 0.03);
    g.lineTo(hx + s * 0.13, hy + s * 0.07);
    g.closePath();
    g.fill();
    g.fillStyle = ink;
    g.beginPath();
    g.arc(hx + s * 0.05, hy - s * 0.02, Math.max(0.8, s * 0.025), 0, TAU);
    g.fill();
  }
  g.restore();
};

export const stubBullet: DrawBullet = (g, look, team, radius) => {
  const r = radius * (look.scale ?? 1);
  const color = look.color ?? (team === 1 ? P.persimmon : P.celadon);
  const core = look.core ?? (team === 1 ? P.dawnHot : P.white);
  const rim = team === 1 ? '#4a1a12' : '#0f2c33';
  const long = look.shape === 'arrow' || look.shape === 'needle' || look.shape === 'feather' || look.shape === 'bolt' || look.shape === 'shard' || look.shape === 'bone';
  g.save();
  g.lineJoin = 'round';
  g.beginPath();
  if (long) {
    g.moveTo(r * 1.9, 0);
    g.lineTo(-r * 0.6, -r * 0.7);
    g.lineTo(-r * 1.6, 0);
    g.lineTo(-r * 0.6, r * 0.7);
    g.closePath();
  } else if (look.shape === 'blade') {
    g.arc(-r * 0.4, 0, r * 1.4, -1.1, 1.1);
    g.arc(-r * 1.1, 0, r * 1.5, 0.75, -0.75, true);
    g.closePath();
  } else if (look.shape === 'egg') {
    g.ellipse(0, 0, r * 1.15, r * 0.9, 0, 0, TAU);
  } else {
    g.arc(0, 0, r, 0, TAU);
  }
  g.strokeStyle = rim;
  g.lineWidth = Math.max(2, r * 0.5);
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.fillStyle = core;
  g.beginPath();
  g.ellipse(long ? r * 0.2 : 0, 0, r * (long ? 0.7 : 0.45), r * (long ? 0.22 : 0.45), 0, 0, TAU);
  g.fill();
  g.restore();
};

const FRAMES: Record<Anim, number> = { idle: 4, walk: 8, windup: 3, attack: 3, crow: 4, stun: 4, hurt: 2, spawn: 5, fly: 4, burrow: 4 };
const FPS: Record<Anim, number> = { idle: 5, walk: 12, windup: 8, attack: 12, crow: 6, stun: 8, hurt: 10, spawn: 9, fly: 10, burrow: 8 };

/** 리그 함수로 그때그때 구워 두는 작은 그림 창고 */
export function createLocalBank(pixelRatio: number, drawChicken: DrawChicken, drawBullet: DrawBullet): SpriteBank {
  const ids = new WeakMap<object, number>();
  let nextId = 1;
  const chickens = new Map<string, SpriteFrame>();
  const bullets = new Map<string, SpriteFrame>();
  const idOf = (o: object): number => {
    let id = ids.get(o);
    if (!id) {
      id = nextId++;
      ids.set(o, id);
    }
    return id;
  };
  return {
    chicken(look, anim, t, flash) {
      const n = FRAMES[anim];
      const loop = anim === 'idle' || anim === 'walk' || anim === 'stun' || anim === 'fly' || anim === 'crow';
      let i = Math.floor(t * FPS[anim]);
      i = loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i));
      const key = `${idOf(look)}|${anim}|${i}|${flash ? 1 : 0}`;
      let f = chickens.get(key);
      if (f) return f;
      const s = look.size;
      const w = s * 2.4;
      const h = s * 2.1;
      const ax = s * 1.2;
      const ay = s * 1.8;
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * pixelRatio);
      c.height = Math.ceil(h * pixelRatio);
      const g = c.getContext('2d')!;
      g.setTransform(pixelRatio, 0, 0, pixelRatio, Math.round(ax * pixelRatio), Math.round(ay * pixelRatio));
      drawChicken(g, look, { anim, t: i / FPS[anim], facing: 1, flash: flash ? 1 : 0, charge: anim === 'crow' ? 0.6 : 0 });
      f = { img: c, w: c.width / pixelRatio, h: c.height / pixelRatio, ax: Math.round(ax * pixelRatio) / pixelRatio, ay: Math.round(ay * pixelRatio) / pixelRatio };
      chickens.set(key, f);
      return f;
    },
    bullet(look, team, radius) {
      const key = `${idOf(look)}|${team}|${radius}`;
      let f = bullets.get(key);
      if (f) return f;
      const half = Math.ceil(radius * (look.scale ?? 1) * 2.6 * pixelRatio) + 2;
      const c = document.createElement('canvas');
      c.width = half * 2;
      c.height = half * 2;
      const g = c.getContext('2d')!;
      g.setTransform(pixelRatio, 0, 0, pixelRatio, half, half);
      drawBullet(g, look, team, radius);
      f = { img: c, w: c.width / pixelRatio, h: c.height / pixelRatio, ax: half / pixelRatio, ay: half / pixelRatio };
      bullets.set(key, f);
      return f;
    },
    async prewarm() {
      /* 그때그때 굽는다 */
    },
    clear() {
      chickens.clear();
      bullets.clear();
    },
  };
}
