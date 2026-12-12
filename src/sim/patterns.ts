/**
 * 탄막 무늬(PatternSpec)를 시간에 맞춰 뿌린다.
 *
 *  aimed  반복마다 표적을 다시 겨눈다. count 발을 spread 로 벌린다
 *  fan    시작할 때의 기준 각도에 고정된 부채꼴
 *  ring   사방으로 고르게. 표적이 가만히 서 있으면 탄 사이에 서게 반 칸 비켜 쏜다
 *  spiral ring 과 같되 반 칸 비킴 없이 rotate 로 돌려 간다
 *  random 기준 각도 둘레 spread 안에서 무작위
 *  wall   기준 각도로 나란히 가는 벽. gap 칸만큼 빈틈이 난다(반복마다 자리가 바뀐다)
 */
import { TAU } from '@/core/math';
import { Projectiles } from './registry';
import { DT } from './types';
import type { EnemyShootSpec, PatternSpec } from './types';
import type { SimEnemy } from './internal';
import { isHeld } from './damage';
import { spawnEnemyShot } from './projectiles';
import type { World } from './world';

export interface PatternRun {
  e: SimEnemy;
  spec: PatternSpec;
  /** 다음에 쏠 반복 번호 */
  i: number;
  /** 다음 발사까지 남은 시간 */
  t: number;
  /** 시작할 때 잡은 기준 각도 */
  base: number;
  live: boolean;
}

const shot: EnemyShootSpec = { proj: '', angle: 0, speed: 0, damage: 0 };

function aimOf(e: SimEnemy): number {
  if (!e.hasAim) return e.facing === 1 ? 0 : Math.PI;
  return Math.atan2(e.aimY - e.y, e.aimX - e.x);
}

export function startPattern(w: World, e: SimEnemy, spec: PatternSpec): PatternRun {
  const run: PatternRun = { e, spec, i: 0, t: 0, base: spec.angle ?? aimOf(e), live: true };
  e.emitting++;
  w.patterns.push(run);
  fire(w, run);
  return run;
}

function fire(w: World, run: PatternRun): void {
  const s = run.spec;
  const e = run.e;
  const i = run.i;
  const count = Math.max(1, Math.round(s.count));
  const rot = (s.rotate ?? 0) * i;
  shot.proj = s.proj;
  shot.speed = s.speed + (s.speedStep ?? 0) * i;
  shot.damage = s.damage;
  shot.range = s.range;
  shot.life = s.life;
  shot.size = s.size;
  shot.status = s.status;
  shot.args = s.args;
  const off = e.radius * 0.6;
  switch (s.shape) {
    case 'aimed':
    case 'fan': {
      const base = (s.shape === 'aimed' ? aimOf(e) : run.base) + rot;
      const spread = s.spread ?? (s.shape === 'aimed' ? 0.5 : 0.9);
      for (let k = 0; k < count; k++) {
        const a = count > 1 ? base + spread * (k / (count - 1) - 0.5) : base;
        shot.angle = a;
        spawnEnemyShot(w, e, shot, e.x + Math.cos(a) * off, e.y + Math.sin(a) * off);
      }
      break;
    }
    case 'ring':
    case 'spiral': {
      const step = TAU / count;
      const base = run.base + rot + (s.shape === 'ring' ? step * 0.5 : 0);
      for (let k = 0; k < count; k++) {
        const a = base + step * k;
        shot.angle = a;
        spawnEnemyShot(w, e, shot, e.x + Math.cos(a) * off, e.y + Math.sin(a) * off);
      }
      break;
    }
    case 'random': {
      const spread = s.spread ?? TAU;
      for (let k = 0; k < count; k++) {
        const a = run.base + rot + w.rng.range(-spread / 2, spread / 2);
        shot.angle = a;
        spawnEnemyShot(w, e, shot, e.x + Math.cos(a) * off, e.y + Math.sin(a) * off);
      }
      break;
    }
    case 'wall': {
      const a = run.base + rot;
      const def = Projectiles.get(s.proj);
      const spacing = def.radius * 2 * (s.size ?? 1) + 6;
      const gap = Math.max(0, Math.min(count - 1, Math.round(s.gap ?? 0)));
      const gapAt = gap > 0 ? w.rng.int(0, count - gap) : -1;
      const px = -Math.sin(a);
      const py = Math.cos(a);
      shot.angle = a;
      for (let k = 0; k < count; k++) {
        if (gapAt >= 0 && k >= gapAt && k < gapAt + gap) continue;
        const d = (k - (count - 1) / 2) * spacing;
        spawnEnemyShot(w, e, shot, e.x + Math.cos(a) * off + px * d, e.y + Math.sin(a) * off + py * d);
      }
      break;
    }
  }
  run.i = i + 1;
  if (run.i >= (s.repeat ?? 1)) finish(run);
  else run.t = s.interval ?? 0.2;
}

function finish(run: PatternRun): void {
  if (!run.live) return;
  run.live = false;
  run.e.emitting--;
}

export function updatePatterns(w: World): void {
  const arr = w.patterns;
  if (arr.length === 0) return;
  let k = 0;
  for (let i = 0; i < arr.length; i++) {
    const run = arr[i];
    if (run.live) {
      const e = run.e;
      if (e.dead || e.fleeT > 0) finish(run);
      else if (!isHeld(e) && !w.truce) {
        run.t -= DT;
        if (run.t <= 0) fire(w, run);
      }
    }
    if (run.live) arr[k++] = run;
  }
  arr.length = k;
}

/** 이 닭이 뿌리던 무늬를 전부 끊는다 (단계 전환, 쓰러짐) */
export function cancelPatterns(w: World, e: SimEnemy): void {
  for (const run of w.patterns) if (run.e === e) finish(run);
}

/** 돌고 있는 무늬를 전부 끊는다 (이 싸움의 우두머리가 쓰러질 때) */
export function cancelAllPatterns(w: World): void {
  for (const run of w.patterns) finish(run);
}

/** 무늬 하나가 끝까지 걸리는 시간 */
export const patternTime = (s: PatternSpec): number => Math.max(0, (s.repeat ?? 1) - 1) * (s.interval ?? 0.2);
