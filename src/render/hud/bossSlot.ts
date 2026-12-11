/**
 * 우두머리 체력바가 지켜야 할 약속(BossBarLayer)과, 그것을 HUD 의 빈자리에 끼우는 이음매.
 *
 * 체력바는 `src/render/hud/bossbar.ts` 가 그린다. 그 파일이 `createBossBar(): BossBarLayer` 를 내보내면
 * `createGameRenderer`(src/render/index.ts)가 알아서 찾아 끼운다 — 다른 파일은 고치지 않는다.
 * 손으로 끼울 때는 `game.setBossBar(layer)`.
 *
 * 체력바는 싸움터(WorldView)를 모른다. 프레임마다 BossBarState 하나를 받아 그리기만 한다:
 *  - 우두머리가 나타나면 uid 가 바뀐다 → 등장 연출(종이가 펴지고, 붓이 획을 긋고, 인장이 찍힌다)을 시작한다.
 *  - hpRatio 가 줄면 타들어 가고, 늘면 붓이 다시 긋는다. 크기와 박자는 체력바가 스스로 잰다.
 *  - 우두머리가 쓰러지면 dead = true 인 상태가 계속 들어온다. 부적이 다 타면 busy 를 false 로 둔다 —
 *    몸까지 사라진 뒤라면 그때 자리가 비워지고 draw 가 더는 불리지 않는다(busy 가 true 여도 6초를 넘기면 끊는다).
 *    다 탄 뒤에도 dead = true 가 더 들어올 수 있다(쓰러지는 연출 동안 몸이 남는 우두머리). 그때는 아무것도 그리지 않는다.
 */
import { Bosses } from '@/sim/registry';
import type { BossBarSkin, BossDef, Enemy, LText, WorldView } from '@/sim/types';
import type { BossBarSlot, BossBarSlotEnv } from './hud';
import type { Rect } from './layout';
import type { FontSet, TextPainter } from './text';

/** 체력바가 프레임마다 받는 우두머리의 상태. 글은 이미 지금 언어로 바뀌어 있다 */
export interface BossBarState {
  /** 우두머리 정의의 id (BossDef.id). 겉모습을 구워 둘 때 열쇠로 쓴다 */
  id: string;
  /** 이 등장의 번호(닭의 id). 바뀌면 새 우두머리다 — 등장 연출을 처음부터 */
  uid: number;
  name: string;
  /** 이름 위의 작은 호칭 줄 */
  title: string;
  skin: BossBarSkin;
  /** 체력 0..1 */
  hpRatio: number;
  /** 단계 경계(체력 비율, 내림차순) */
  thresholds: readonly number[];
  /** 지금 단계. 0 부터 */
  phase: number;
  /** 피해를 받지 않는 중 */
  invuln: boolean;
  /** 울음 게이지 0..1. 울음을 모으지 않을 때는 null */
  crow: number | null;
  /** 체력바 아래 한 줄 대사. 없으면 null */
  bark: string | null;
  /** 싸움터의 등장 연출이 끝나기까지 남은 시간(초) */
  introT: number;
  /** 쓰러졌다. 이때부터 hpRatio 는 0 이다 */
  dead: boolean;
}

/** 체력바가 그릴 자리와 화면 사정 */
export interface BossBarEnv {
  /**
   * 비워 둔 자리 (CSS 픽셀). 가운데 위, 화면 너비의 46% (420..860 px).
   * 가만히 있을 때의 그림은 이 안에 든다. 재·불티·먹방울은 밖으로 날려도 되고, 한 줄 대사는 아래로 18u 까지 내려써도 된다.
   */
  rect: Rect;
  /** HUD 단위 하나의 CSS 픽셀 수 (설정의 글씨 배율이 이미 곱해져 있다). 치수는 전부 이 값의 배수로 */
  u: number;
  /** CSS 픽셀 하나의 기기 픽셀 수. g 에는 이미 이 배율이 걸려 있다. 미리 굽는 그림은 이 배율로 굽는다 */
  dpr: number;
  /** 설정의 글씨·HUD 배율 0.85..1.3 */
  uiScale: number;
  /** 화면 크기 (CSS 픽셀) */
  screenW: number;
  screenH: number;
  /** 번쩍임 줄이기 설정 */
  reduceFlash: boolean;
  /** HUD 와 함께 쓰는 글 그리개. painter.draw 의 좌표와 크기는 기기 픽셀이다(g 의 변환을 풀고 쓴다) */
  painter: TextPainter;
  /** 글꼴 이름 (display · read · ui · num) */
  fonts: Readonly<FontSet>;
  /** 소리를 내 달라고 알린다. 예: sfx('ui_stamp') — 인장이 찍힐 때 */
  sfx(name: string): void;
  /**
   * 우두머리의 몸(발에서 볏까지)이 이 자리(rect) 밑에 든 몫 0..1. 싸움터 위쪽으로 간 우두머리를 가리지 않게
   * 체력바가 옅어진다. 카메라를 모르면 0
   */
  under?: number;
}

/** `src/render/hud/bossbar.ts` 가 지켜야 할 꼴 */
export interface BossBarLayer {
  /**
   * 프레임마다 한 번. g 는 CSS 픽셀 단위다(변환 dpr 이 걸려 있다). 상태를 남기지 않는다 —
   * 부르는 쪽이 save/restore 로 감싸지만, 합성 모드와 알파는 스스로 되돌려 둔다.
   * dt = 지난 프레임 뒤 흐른 실제 시간(초). 히트스톱 동안에는 불리지 않는다.
   */
  draw(g: CanvasRenderingContext2D, state: Readonly<BossBarState>, env: Readonly<BossBarEnv>, dt: number): void;
  /** 아직 화면에 남길 것이 있는가. 우두머리가 쓰러진 뒤 부적이 다 타면 false */
  readonly busy: boolean;
  /** 싸움터가 바뀔 때: 하던 연출을 버리고 빈 상태로 */
  reset(): void;
  destroy?(): void;
}

/** `src/render/hud/bossbar.ts` 가 내보내야 하는 함수 */
export type BossBarFactory = () => BossBarLayer;

export interface BossBarSlotOptions {
  /** 번쩍임 줄이기 설정을 읽는다 */
  reduceFlash?: () => boolean;
  /** 콘텐츠의 글을 지금 언어로. 생략하면 한국어 */
  text?: (t: LText) => string;
  /** 체력바가 내는 소리 이름을 받는다 */
  sfx?: (name: string) => void;
}

/** 쓰러진 뒤 체력바를 붙잡아 두는 가장 긴 시간(초) */
const LINGER_MAX = 6;

const blankSkin: BossBarSkin = { paper: '#d6c59c', ink: '#b3261c', seal: '닭', edge: 'ember' };

/**
 * 우두머리의 몸이 화면의 rect 밑에 든 몫 0..1 (몸 상자 넓이에 대한 겹친 넓이).
 * 몸 상자는 발 자리에서 위로 둘레의 2.7배(볏 끝), 아래로 0.4배, 옆으로 1.1배 (게임의 등장 화면 담기와 같은 어림)
 */
export function underRect(e: Pick<Enemy, 'x' | 'y' | 'radius'>, rect: Rect, cam: Readonly<{ scale: number; tx: number; ty: number }>, dpr: number): number {
  const k = cam.scale / dpr;
  const ox = cam.tx / dpr;
  const oy = cam.ty / dpr;
  const r = e.radius;
  const x0 = (e.x - r * 1.1) * k + ox;
  const x1 = (e.x + r * 1.1) * k + ox;
  const y0 = (e.y - r * 2.7) * k + oy;
  const y1 = (e.y + r * 0.4) * k + oy;
  const w = Math.max(0, Math.min(x1, rect.x + rect.w) - Math.max(x0, rect.x));
  const h = Math.max(0, Math.min(y1, rect.y + rect.h) - Math.max(y0, rect.y));
  const area = (x1 - x0) * (y1 - y0);
  return area > 1e-6 ? Math.min(1, (w * h) / area) : 0;
}

/**
 * 우두머리와, 그만한 덩치의 닭(반반의 튀긴 쪽 · 헛첫닭처럼 우두머리와 함께 싸우는 큰 몸) 가운데
 * 칸 밑에 가장 많이 든 몫
 */
function underBoss(world: WorldView, boss: Enemy, rect: Rect, cam: Readonly<{ scale: number; tx: number; ty: number }>, dpr: number): number {
  let best = underRect(boss, rect, cam, dpr);
  const big = boss.radius * 0.7;
  for (const o of world.enemies) {
    if (o === boss || o.dead || o.radius < big) continue;
    const k = underRect(o, rect, cam, dpr);
    if (k > best) best = k;
  }
  return best;
}

/**
 * 막기(BossDef.guard)가 아무에게서 온 것도 아닌 피해까지 다 막는가: 그렇다면 지금은 무엇으로도 닿지 않는다 (무정란이
 * 곁알 여섯에 싸인 동안). 엔진의 무적 표시(invuln)는 거짓이어도 체력바는 접어 둔다 — 맞아도 줄지 않는 체력을 펼쳐 두지 않게.
 * 쏜 쪽이나 방향을 보고 막는 것(오골의 칼 앞 받아넘기기)은 by 가 없으면 막지 않으니 여기 걸리지 않는다
 */
export function guardShut(def: Pick<BossDef, 'guard'> | undefined, e: Enemy, world: WorldView): boolean {
  if (!def?.guard) return false;
  try {
    return def.guard(e, 1, null, 'phys', world) <= 0;
  } catch {
    return false;
  }
}

/** BossBarLayer 를 HUD 의 우두머리 자리에 맞는 꼴로 감싼다 */
export function createBossBarSlot(layer: BossBarLayer, opts: BossBarSlotOptions = {}): BossBarSlot & { readonly layer: BossBarLayer } {
  const text = opts.text ?? ((t: LText): string => t.ko);
  const state: BossBarState = {
    id: '',
    uid: -1,
    name: '',
    title: '',
    skin: blankSkin,
    hpRatio: 1,
    thresholds: [],
    phase: 0,
    invuln: false,
    crow: null,
    bark: null,
    introT: 0,
    dead: false,
  };
  /** 상태가 채워져 있는가 (한 번이라도 우두머리를 본 뒤) */
  let held = false;
  let def: BossDef | undefined;
  let linger = 0;
  let barkRef: LText | null = null;
  let barkStr: string | null = null;

  const env: BossBarEnv = {
    rect: { x: 0, y: 0, w: 0, h: 0 },
    u: 1,
    dpr: 1,
    uiScale: 1,
    screenW: 0,
    screenH: 0,
    reduceFlash: false,
    painter: null as unknown as TextPainter,
    fonts: null as unknown as FontSet,
    sfx: (name) => opts.sfx?.(name),
    under: 0,
  };
  const fontSet: FontSet = { display: '', read: '', ui: '', num: '' };
  let fontVersion = -1;

  function bossOf(world: WorldView): Enemy | null {
    const id = world.combat.bossId;
    if (id < 0) return null;
    const e = world.getEnemy(id);
    return e && e.boss && !e.dead ? e : null;
  }

  function read(e: Enemy, world: WorldView): void {
    const b = e.boss!;
    if (!held || state.uid !== e.id || state.id !== b.defId) {
      def = Bosses.find(b.defId);
      state.id = b.defId;
      state.uid = e.id;
      state.name = def ? text(def.name) : text(e.def.name);
      state.title = def ? text(def.title) : '';
      state.skin = def?.bar ?? blankSkin;
      held = true;
    }
    state.hpRatio = e.maxHp > 0 ? Math.max(0, Math.min(1, e.hp / e.maxHp)) : 0;
    state.thresholds = b.thresholds;
    state.phase = b.phase;
    state.invuln = b.invuln || guardShut(def, e, world);
    state.crow = e.crow > 0.001 ? Math.min(1, e.crow) : null;
    if (b.bark && b.barkT > 0) {
      // 같은 대사를 프레임마다 다시 옮기지 않는다
      if (b.bark !== barkRef) {
        barkRef = b.bark;
        barkStr = text(b.bark);
      }
      state.bark = barkStr;
    } else {
      state.bark = null;
    }
    state.introT = b.introT;
    // 쓰러지는 연출 동안 몸이 남아 있는 우두머리도 있다: 체력이 바닥나면 그때부터 쓰러진 것으로 본다
    state.dead = e.hp <= 0;
    linger = 0;
  }

  return {
    layer,
    shown(world) {
      if (bossOf(world)) return true;
      if (!held) return false;
      // 쓰러진 뒤: 부적이 다 탈 때까지만 자리를 잡아 둔다
      if (state.dead && (!layer.busy || linger >= LINGER_MAX)) {
        held = false;
        layer.reset();
        return false;
      }
      return true;
    },
    draw(g, rect, world, dt, slot: BossBarSlotEnv) {
      const e = bossOf(world);
      if (e) {
        read(e, world);
      } else if (held) {
        if (!state.dead) {
          state.dead = true;
          state.hpRatio = 0;
          state.crow = null;
          state.bark = null;
          state.invuln = false;
          linger = 0;
        } else {
          linger += dt;
        }
      } else {
        return;
      }
      env.rect = rect;
      env.under = e && slot.cam ? underBoss(world, e, rect, slot.cam, slot.dpr) : 0;
      env.u = slot.u;
      env.dpr = slot.dpr;
      env.uiScale = slot.uiScale;
      env.screenW = g.canvas.width / slot.dpr;
      env.screenH = g.canvas.height / slot.dpr;
      env.reduceFlash = opts.reduceFlash?.() ?? false;
      env.painter = slot.painter;
      if (fontVersion !== slot.painter.version) {
        fontVersion = slot.painter.version;
        fontSet.display = slot.painter.family('display');
        fontSet.read = slot.painter.family('read');
        fontSet.ui = slot.painter.family('ui');
        fontSet.num = slot.painter.family('num');
      }
      env.fonts = fontSet;
      layer.draw(g, state, env, dt);
    },
    reset() {
      held = false;
      linger = 0;
      barkRef = null;
      barkStr = null;
      state.uid = -1;
      state.dead = false;
      layer.reset();
    },
  };
}
