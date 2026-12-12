/**
 * 붙박이 층들이 함께 보는 것: 주입받은 그림 창고·리그, 프레임 시계, 구운 그림 창고, 이번 프레임에 보이는 것들.
 */
import { Characters, Props, Weapons } from '@/sim/registry';
import type { Ally, Enemy, Player, Prop, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import type { Ambient } from '../ground/common';
import type { GroundCache } from '../ground/index';
import type { LightBuffer } from '../light';
import type { ChickenLook, ChickenPose } from '../look';
import type { AllyRig, BossOverlayRig, CreatureRig, G, HeldRig, PropRig, SpriteBank } from '../rigs/api';
import type { DrawKit } from '../rigs/kit';
import type { PickupSprites } from './pickups';
import type { FlipCache, RotCache, ShadowCache } from './util';

export interface RenderSettings {
  /** 화면 흔들림 세기 0..1 */
  shake: number;
  /** 번쩍임 줄이기 */
  reduceFlash: boolean;
  /** 닭의 탄에 흰 테두리 (그림 창고를 만들 때 같은 값을 넘긴다) */
  boldBullets: boolean;
  /** 피해 숫자 (연출 쪽이 읽는다) */
  damageNumbers: boolean;
}

export interface RigSet {
  creatures: Readonly<Record<string, CreatureRig>>;
  held: Readonly<Record<string, HeldRig>>;
  props: Readonly<Record<string, PropRig>>;
  allies: Readonly<Record<string, AllyRig>>;
  bossOverlays: Readonly<Record<string, BossOverlayRig>>;
  drawChicken(g: G, look: ChickenLook, pose: ChickenPose): void;
}

/**
 * 몸의 중심(시뮬레이션 좌표)에서 발까지: 반지름의 이 비율만큼 아래에 발을 둔다.
 * 판정 원이 그림의 아랫배쯤에 오게 해서, 탄은 몸에 맞고 장판은 발밑과 거의 겹친다.
 */
export const FOOT = 0.45;

/**
 * 정의의 이름과 그림의 이름은 따로다(캐릭터 둘이 한 리그를 쓸 수 있다). 정의가 아직 없으면 이름을 그대로 쓴다.
 */
export const creatureRigName = (charId: string): string => Characters.find(charId)?.rig ?? charId;
export const heldRigName = (weaponId: string): string => Weapons.find(weaponId)?.held ?? weaponId;
export const propRigName = (propId: string): string => Props.find(propId)?.rig ?? propId;

export const Kind = { Enemy: 0, Player: 1, Ally: 2, Prop: 3 } as const;
export type Kind = (typeof Kind)[keyof typeof Kind];

export interface Item {
  kind: Kind;
  /** 보간된 몸 중심 */
  x: number;
  y: number;
  /** 발이 닿는 y (정렬 기준) */
  fy: number;
  ref: Enemy | Player | Ally | Prop;
}

/** 이번 프레임에 화면에 걸치는 것들. 렌더러가 프레임마다 한 번 채운다 */
export class Scene {
  /** 발 높이 순으로 정렬된 목록 */
  readonly items: Item[] = [];
  private pool: Item[] = [];
  private used = 0;

  private push(kind: Kind, x: number, y: number, fy: number, ref: Item['ref']): void {
    let it = this.pool[this.used];
    if (!it) {
      it = { kind, x, y, fy, ref };
      this.pool.push(it);
    } else {
      it.kind = kind;
      it.x = x;
      it.y = y;
      it.fy = fy;
      it.ref = ref;
    }
    this.used++;
    this.items.push(it);
  }

  build(world: WorldView, cam: Camera, alpha: number): void {
    this.used = 0;
    this.items.length = 0;
    const v = cam.view;
    const es = world.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i]!;
      if (e.dead) continue;
      const x = e.px + (e.x - e.px) * alpha;
      const y = e.py + (e.y - e.py) * alpha;
      const reach = e.def.look.size * e.scale * 1.7 + 24;
      if (x + reach < v.x0 || x - reach > v.x1 || y + reach < v.y0 || y - reach * 2 > v.y1) continue;
      this.push(Kind.Enemy, x, y, y + e.radius * FOOT, e);
    }
    const ps = world.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (!p.alive && !p.downed) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      this.push(Kind.Player, x, y, y + p.radius * FOOT, p);
    }
    const as = world.allies;
    for (let i = 0; i < as.length; i++) {
      const a = as[i]!;
      if (a.dead) continue;
      const x = a.px + (a.x - a.px) * alpha;
      const y = a.py + (a.y - a.py) * alpha;
      if (x + 80 < v.x0 || x - 80 > v.x1 || y + 80 < v.y0 || y - 120 > v.y1) continue;
      this.push(Kind.Ally, x, y, y + a.radius * FOOT, a);
    }
    const pr = world.props;
    for (let i = 0; i < pr.length; i++) {
      const p = pr[i]!;
      if (p.dead) continue;
      const reach = Math.max(p.r, p.w, p.h, 40) + 60;
      if (p.x + reach < v.x0 || p.x - reach > v.x1 || p.y + reach < v.y0 || p.y - reach * 2 > v.y1) continue;
      // 밟고 지나가는 것(막지 않는 소품)은 뒤쪽 가장자리로 줄을 세운다: 그 위에 선 몸이 늘 위에 그려진다
      this.push(Kind.Prop, p.x, p.y, p.solid ? p.y : p.y - Math.max(p.r, p.h * 0.5), p);
    }
    this.items.sort(byFeet);
  }
}

const byFeet = (a: Item, b: Item): number => a.fy - b.fy;

export interface Shared {
  bank: SpriteBank;
  rigs: RigSet;
  kit: DrawKit;
  settings(): RenderSettings;
  /** 렌더 시계(초). 멈춤(히트스톱) 동안에는 흐르지 않는다 */
  time: number;
  frame: number;
  /** 캔버스 크기 (기기 픽셀) */
  canvasW: number;
  canvasH: number;
  scene: Scene;
  flips: FlipCache;
  rots: RotCache;
  shadows: ShadowCache;
  pickups: PickupSprites;
  light: LightBuffer;
  ground: GroundCache;
  ambient: Ambient;
  /** 이름표 글꼴 */
  font: string;
}
