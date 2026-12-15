/**
 * 그림의 문. 게임 루프는 여기 한 곳만 부른다.
 *
 *   const game = createGameRenderer(canvas, { settings: () => meta.settings, icons, fonts: FONT });
 *   // 길목이 시작될 때
 *   game.reset();
 *   game.renderer.setBiome({ ground: biome.ground, ambient: biome.ambient }, world.arena);
 *   void game.bank.prewarm(looks);
 *   // 프레임마다 (world.fx 를 비우기 전에)
 *   game.fxApi.play(world.fx, world);
 *   game.renderer.draw(world, alpha, dt);
 *
 * 여기서 잇는 것: 그림 창고(구운 닭·탄) + 리그 등록소 + 그림 도구 + 렌더러 + 연출 층 + HUD 층 + 우두머리 체력바 자리.
 * 창 크기와 기기 배율이 바뀌는 것도 여기서 챙긴다(캔버스 크기, 그림 창고를 새 배율로 다시 굽기).
 *
 * 우두머리 체력바: `src/render/hud/bossbar.ts` 가 `createBossBar(): BossBarLayer` 를 내보내면 저절로 끼워진다.
 * 약속은 `hud/bossSlot.ts` 의 BossBarLayer, 자리는 HUD 배치의 `bossBar` 칸(가운데 위)이다.
 */
import type { LText } from '@/sim/types';
import { createSpriteBank, type BankStats, type ChickenSpriteBank } from './bake';
import { LAYER } from './fx/api';
import { createFx, type FxSystem } from './fx/index';
import { createBossBarSlot, type BossBarFactory, type BossBarLayer } from './hud/bossSlot';
import { createHud, type Hud, type HudLabels, type HudRun } from './hud/hud';
import { TextPainter, type FontSet } from './hud/text';
import type { IconApi } from './icons/api';
import type { ChickenLook } from './look';
import { createRenderer, type Renderer, type RenderSettings, type RigSet } from './renderer';
import { drawChicken } from './rigs/chicken';
import { allyRigs, bossOverlays, creatureRigs, heldRigs, propRigs } from './rigs/index';
import { kit } from './rigs/kit';

export { createRenderer, LAYER, Camera } from './renderer';
export type { Renderer, RendererOptions, RenderSettings, RenderStats, RigSet, BiomeLook, RenderLayer, FxHost, DecalKind, DecalOpts } from './renderer';
export { createSpriteBank } from './bake';
export type { ChickenSpriteBank, BankStats, SpriteBankOptions } from './bake';
export { createFx, defineFx, fxKinds, hasFx } from './fx/index';
export type { FxApi, FxHandler, FxOptions, FxStats, FxSystem } from './fx/index';
export { createHud } from './hud/hud';
export type { Hud, HudConfig, HudLabels, HudRun, BossBarSlot, BossBarSlotEnv } from './hud/hud';
export { layoutHud } from './hud/layout';
export type { HudLayout, Rect } from './hud/layout';
export { TextPainter, DEFAULT_FONTS } from './hud/text';
export type { FontSet, FontRole, TextStyle } from './hud/text';
export { createBossBarSlot } from './hud/bossSlot';
export type { BossBarEnv, BossBarFactory, BossBarLayer, BossBarState } from './hud/bossSlot';
export type { IconApi } from './icons/api';

/** 설정에서 그림이 읽는 것. src/meta 의 Settings 를 그대로 넘겨도 맞는다 */
export interface GameRenderSettings extends RenderSettings {
  /** 화면 글씨·HUD 배율 0.85..1.3 (기본 1) */
  uiScale?: number;
  /** 싸움 중 시간 표시 */
  showTimer?: boolean;
}

export interface GameRendererOptions {
  /** 지금 설정. 프레임마다 읽으므로 같은 객체를 돌려주면 된다(값이 바뀌면 바로 따른다) */
  settings: () => GameRenderSettings;
  /** HUD 의 연장·재주 칸에 그릴 도안 */
  icons: IconApi;
  /** 글꼴 이름 (display · read · ui · num). 생략한 것은 기본 이름 */
  fonts?: Partial<FontSet>;
  /** 낟알과 단계. 없으면 HUD 가 낟알 줄을 그리지 않는다 */
  run?: () => HudRun | null;
  /** 고유 재주 칸에 적을 글쇠 이름 */
  activeKey?: () => string;
  /** HUD 의 붙박이 글 (목표 이름 등) */
  labels?: Partial<HudLabels>;
  /** 콘텐츠의 글(우두머리 이름·대사)을 지금 언어로. 생략하면 한국어 */
  text?: (t: LText) => string;
  /** 그림 쪽이 내 달라는 소리(우두머리 체력바의 인장 등)를 받는다 */
  sfx?: (name: string) => void;
  /**
   * 우두머리 체력바. 생략하면 src/render/hud/bossbar.ts 의 createBossBar 를 찾아 쓰고, 그것도 없으면 비워 둔다.
   * null 을 주면 끼우지 않는다.
   */
  bossBar?: BossBarLayer | null;
  /** 각성 칸의 잠긴 열쇠 표시: 이 패가 아직 잠겼는가 (생략하면 잠긴 것이 없다) */
  locked?: (kind: 'card', id: string) => boolean;
}

export interface GameRenderer {
  /** 싸움 화면 렌더러: draw · setBiome · freeze · camera · addLayer … */
  readonly renderer: Renderer;
  /** 판 안의 HUD 층 */
  readonly hud: Hud;
  /**
   * 구운 그림 창고. 길목에 들어서기 전에 bank.prewarm(looks) 로 미리 굽는다.
   * 배율이 바뀌면 속이 새 창고로 갈리지만 이 객체는 그대로다(미리 구워 달라던 생김새는 새 배율로 다시 굽는다).
   */
  readonly bank: ChickenSpriteBank;
  /** 연출 장치. 프레임마다 fxApi.play(world.fx, world) — 배열은 건드리지 않는다 */
  readonly fxApi: FxSystem;
  /** 지금 끼워져 있는 우두머리 체력바 (없으면 null) */
  readonly bossBar: BossBarLayer | null;
  /** 우두머리 체력바를 끼운다. null 이면 뺀다 */
  setBossBar(layer: BossBarLayer | null): void;
  /** 길목이 바뀔 때: 떠 있는 연출, HUD 의 따라붙던 값, 우두머리 체력바를 비운다 */
  reset(): void;
  /** 캔버스 크기를 다시 맞춘다. 창 크기 변화는 알아서 따르므로 보통 부를 일이 없다 */
  resize(): void;
  destroy(): void;
}

/** 등록된 리그 전부 + 닭 리그 */
export const RIGS: RigSet = {
  creatures: creatureRigs,
  held: heldRigs,
  props: propRigs,
  allies: allyRigs,
  bossOverlays,
  drawChicken,
};

// 우두머리 체력바 파일이 있으면 싣는다. 없으면 빈 묶음이라 아무 일도 없다
const bossBarMods = import.meta.glob<{ createBossBar?: BossBarFactory }>('./hud/bossbar.ts', { eager: true });

function findBossBar(): BossBarLayer | null {
  for (const mod of Object.values(bossBarMods)) {
    if (typeof mod.createBossBar === 'function') return mod.createBossBar();
  }
  return null;
}

export function createGameRenderer(canvas: HTMLCanvasElement, opts: GameRendererOptions): GameRenderer {
  const settings = opts.settings;
  const uiScale = (): number => settings().uiScale ?? 1;
  const painter = new TextPainter(opts.fonts);

  // 처음에는 배율을 모른다. 렌더러가 캔버스를 재고 나면 제 배율로 다시 만든다
  let bold = settings().boldBullets;
  let inner = createSpriteBank(1, { boldBullets: bold });
  /** 미리 구워 달라던 생김새: 배율이 바뀌면 새 창고에 다시 굽는다 */
  let warmed: readonly ChickenLook[] = [];

  const renderer = createRenderer(canvas, {
    bank: inner,
    rigs: RIGS,
    kit,
    settings,
    font: painter.family('ui'),
    onScale: (scale) => swapBank(scale),
  });

  function swapBank(scale: number): void {
    if (Math.abs(inner.pixelRatio - scale) < 1e-6) return;
    const old = inner;
    inner = createSpriteBank(scale, { boldBullets: bold });
    renderer.setBank(inner);
    old.clear();
    if (warmed.length > 0) void inner.prewarm(warmed);
  }
  swapBank(renderer.pixelScale);

  const bank: ChickenSpriteBank = {
    get pixelRatio() {
      return inner.pixelRatio;
    },
    chicken: (look, anim, t, flash, facing) => inner.chicken(look, anim, t, flash, facing),
    bullet: (look, team, radius) => inner.bullet(look, team, radius),
    prewarm(looks) {
      warmed = looks.slice();
      return inner.prewarm(warmed);
    },
    clear() {
      warmed = [];
      inner.clear();
      // 렌더러가 쥐고 있는 뒤집은 그림·돌린 탄도 같이 버린다
      renderer.setBank(inner);
    },
    stats: (): BankStats => inner.stats(),
    setBoldBullets(on) {
      bold = on;
      inner.setBoldBullets(on);
      renderer.setBank(inner);
    },
  };

  // 설정이 판 도중에 바뀌는 것: 굵은 탄
  const offWatch = renderer.addLayer({
    order: LAYER.GROUND - 1,
    space: 'screen',
    draw() {
      const want = settings().boldBullets;
      if (want !== bold) bank.setBoldBullets(want);
    },
  });

  const fxApi = createFx(renderer, { settings, painter, uiScale });
  const hud = createHud(renderer, {
    icons: opts.icons,
    painter,
    uiScale,
    run: opts.run,
    showTimer: () => settings().showTimer === true,
    activeKey: opts.activeKey,
    labels: opts.labels,
    locked: opts.locked,
  });

  let bossBar: BossBarLayer | null = null;
  function setBossBar(layer: BossBarLayer | null): void {
    if (layer === bossBar) return;
    bossBar?.destroy?.();
    bossBar = layer;
    hud.setBossBar(
      layer
        ? createBossBarSlot(layer, {
            reduceFlash: () => settings().reduceFlash,
            text: opts.text,
            sfx: opts.sfx,
          })
        : null,
    );
  }
  setBossBar(opts.bossBar === undefined ? findBossBar() : opts.bossBar);

  // 창 크기와 기기 배율을 따라간다
  const resize = (): void => renderer.resize();
  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
  }
  if (typeof window !== 'undefined') window.addEventListener('resize', resize);

  return {
    renderer,
    hud,
    bank,
    fxApi,
    get bossBar() {
      return bossBar;
    },
    setBossBar,
    reset() {
      fxApi.clear();
      hud.reset();
    },
    resize,
    destroy() {
      observer?.disconnect();
      if (typeof window !== 'undefined') window.removeEventListener('resize', resize);
      offWatch();
      bossBar?.destroy?.();
      bossBar = null;
      fxApi.destroy();
      hud.destroy();
      renderer.destroy();
      inner.clear();
    },
  };
}
