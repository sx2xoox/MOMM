/**
 * 게임 호스트: 브라우저에서 판을 돌리는 바깥 껍데기. 문(src/main.ts)이 한 번 부른다.
 *
 *  무대 맨 아래에 캔버스를 깔고 그림(createGameRenderer)을 세운다. 판이 열려 있는 동안만 고정 간격 루프를 돌린다.
 *  bridge 의 game.startRun / continueRun / quitToHub 를 판 세션에 잇는다.
 *  탭이 가려지면 루프와 소리를 재우고(싸우던 중이면 멈춤 창을 연다), 돌아오면 깨운다. 창이 초점을 잃어도 싸움은 멈춘다.
 *  F 는 온 화면(싸움 중에 F 가 조작에 배정돼 있으면 그 조작이 먼저다). 기기 배율이 바뀌면 캔버스를 다시 맞춘다.
 *  틱이나 그림이 던지면 루프를 세우고 세션이 쪽지를 띄운다(이어하기 저장은 남는다).
 */
import { effect, untracked } from '@preact/signals';
import { audio } from '@/audio';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { PAD_LABEL } from '@/input';
import type { InputManager } from '@/input/types';
import { meta } from '@/meta';
import { icons } from '@/render/icons';
import { hudInsets, type HudLayout } from '@/render/hud/layout';
import { createGameRenderer, type GameRenderer, type HudRun } from '@/render/index';
import { P } from '@/render/palette';
import { Cards } from '@/sim/registry';
import { QUICK_NIGHT_PACE } from '@/sim/run';
import { DT, type WorldView } from '@/sim/types';
import { keyName } from '@/ui/components/KeyCap';
import { toast as showToast } from '@/ui/components/Toast';
import { installHandlers, screen } from './bridge';
import { FixedLoop, MAX_STEPS } from './loop';
import { closeRun, configureSessions, currentSession, openRun, provideKeyLabel, resumeRun, session, type RunSession, type SessionView } from './session';
import * as S from './state';

export interface GameEnv {
  /** 무대 (#stage). 캔버스가 맨 아래에 깔린다 */
  stage: HTMLElement;
  input: InputManager;
}

export interface Game {
  readonly renderer: GameRenderer;
  readonly loop: FixedLoop;
  readonly canvas: HTMLCanvasElement;
  /** 지금 판 (없으면 null) */
  current(): RunSession | null;
  destroy(): void;
}

export function startGame(env: GameEnv): Game {
  const { stage, input } = env;
  const canvas = document.createElement('canvas');
  canvas.className = 'stage__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.visibility = 'hidden';
  stage.insertBefore(canvas, stage.firstChild);

  const settings = () => meta.save.value.settings;
  const hudRun: HudRun = { xp: 0, xpNext: 1, level: 1 };
  const renderer = createGameRenderer(canvas, {
    settings,
    icons,
    text: tx,
    sfx: (name) => audio.play(name),
    run: () => {
      const s = currentSession();
      if (!s) return null;
      hudRun.xp = s.run.xp;
      hudRun.xpNext = s.run.xpNext;
      hudRun.level = s.run.level;
      return hudRun;
    },
    activeKey: () => {
      const device = input.device.peek();
      if (device === 'gamepad') return PAD_LABEL.skill;
      if (device === 'touch') return '';
      const code = settings().keys.skill[0];
      return code ? keyName(code) : '';
    },
    labels: {
      objective: {
        purge: t('core.hud.purge'),
        survive: t('core.hud.survive'),
        silence: t('core.hud.silence'),
        hunt: t('core.hud.hunt'),
        boss: t('core.hud.boss'),
      },
      dawn: t('core.hud.dawn'),
      downed: t('core.hud.downed'),
    },
    // 각성 칸의 잠긴 열쇠: 이 패가 굴에서 아직 풀리지 않았는가
    locked: (_kind, id) => {
      const def = Cards.find(id);
      return def !== undefined && !meta.isUnlocked(def);
    },
  });
  provideKeyLabel(keyName);

  // 싸움과 그 직후의 보상 고르기 동안은 싸움터를 그린다(고르는 동안은 멈춘 장면). 지도·장터·쉼터·사건·이야기에서는
  // 싸움터를 지우고 밤빛으로 덮어 둔다. 판이 끝났을 때는 마지막 장면을 남긴다(결과 덧판이 그 위에 덮인다)
  let blankedAt = '';
  /** 우두머리 등장 때 담는 자리와, 거기서 밤손님에게 돌아오는 정도 (1 = 그 자리, 0 = 밤손님) */
  let introSpot: { x: number; y: number } | null = null;
  let introMix = 0;
  const loop = new FixedLoop({
    tick: () => currentSession()?.tick(),
    draw: (alpha, dt) => {
      const s = currentSession();
      if (!s) return;
      const w = s.run.world;
      if (s.arenaVisible()) {
        // 우두머리 등장 쪽지 동안은 우두머리와 밤손님을 한 화면에 담는다. 쪽지가 닫히면 천천히 밤손님에게 돌아온다
        const cam0 = renderer.renderer.camera;
        const spot = S.bossIntro.peek() !== null ? introFrame(w, cam0.viewW, cam0.viewH, introPads(renderer.hud.layout(), cam0.screenH, cam0.zoom)) : null;
        if (spot) {
          introSpot = spot;
          introMix = 1;
        } else if (introMix > 0) {
          introMix = Math.max(0, introMix - dt / INTRO_EASE_BACK);
        }
        renderer.renderer.setFocus(introMix > 0 ? introSpot : null, introMix * introMix * (3 - 2 * introMix));
        renderer.renderer.draw(w, alpha, dt);
        const cam = renderer.renderer.camera;
        audio.setListener(cam.x, cam.y);
        blankedAt = '';
      } else if (s.run.phase !== 'ended') {
        const size = `${canvas.width}x${canvas.height}`;
        if (blankedAt !== size) {
          blank();
          blankedAt = size;
        }
      }
      s.frame(dt);
    },
    held: () => {
      const s = currentSession();
      return s === null || s.held() || renderer.renderer.frozen;
    },
    // 빠른 밤(quickNight): 싸움 동안 화면 한 장에 1.5틱. 함께하기의 손님은 방장이 보낸 판의 규칙을 따른다
    pace: () => {
      const s = currentSession();
      return s !== null && s.run.phase === 'combat' && s.run.mods.flags.quickNight === true ? QUICK_NIGHT_PACE : 1;
    },
    onError: (err, where) => {
      const s = currentSession();
      if (s) s.fail(err, where);
      else console.error(`[첫닭] ${where} 에서 멈췄다`, err);
    },
  });

  const view: SessionView = {
    fightBegan(world, biome, looks) {
      renderer.reset();
      if (biome) renderer.renderer.setBiome({ ground: biome.ground, ambient: biome.ambient }, world.arena);
      if (looks.length > 0) void renderer.bank.prewarm(looks);
      loop.resetTime();
    },
    fx(events, world) {
      renderer.fxApi.play(events, world);
    },
    screen() {
      return renderer.renderer.camera;
    },
    slow(factor, seconds) {
      loop.slow(factor, seconds);
    },
  };

  function blank(): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = P.night;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.restore();
  }

  configureSessions({ meta, audio, input, view }, (s) => {
    if (s) {
      renderer.reset();
      loop.resetTime();
      if (document.visibilityState !== 'hidden') loop.start();
    } else {
      loop.stop();
      renderer.reset();
      blank();
    }
  });

  installHandlers({
    startRun: (opts) => {
      openRun(opts);
    },
    continueRun: () => {
      resumeRun();
    },
    quitToHub: () => closeRun('hub'),
  });

  const offs: Array<() => void> = [];

  // 판 쪽의 알림은 화면 틀의 쪽지 자리로 (제목·굴에서 이어하기를 누른 경우도 있어 늘 듣는다)
  offs.push(
    effect(() => {
      const n = S.toast.value;
      // 쪽지 목록을 읽고 고치는 일은 이 effect 가 듣지 않는다 (듣으면 제 손으로 저를 다시 깨운다)
      if (n) untracked(() => showToast(n.text, n.seal !== undefined ? { seal: n.seal } : {}));
    }),
  );

  // 캔버스는 판 안에서만 보인다
  offs.push(
    effect(() => {
      canvas.style.visibility = screen.value === 'run' ? 'visible' : 'hidden';
    }),
  );

  // 멈춤 신호 (Esc · P · 패드 Start · 터치 멈춤 단추)
  offs.push(
    input.onMenu((e) => {
      if (e !== 'pause' || screen.peek() !== 'run' || S.crash.peek() !== null) return;
      if (S.results.peek() !== null) return;
      session.togglePause();
    }),
  );

  // 탭이 가려지면 재운다. 싸우던 중이면 돌아왔을 때 멈춤 창이 떠 있다.
  // 함께하기는 재우지 않는다: 이 기기가 서면 방장이면 동무의 닭이, 손님이면 제 밤손님이 선다. 가려진 탭의 타이머는
  // 드물게(1초에 한 번쯤) 깨므로, 깰 때마다 흐른 시간만큼(HIDDEN_CATCHUP 초까지) 몰아서 민다
  let hiddenTimer: ReturnType<typeof setInterval> | null = null;
  let hiddenAt = 0;
  // 함께하기의 방장: 오래 가려진 탭은 브라우저가 1분에 한 번만 깨워 동무의 닭이 선다. 가려진 동안은 탭 이름으로,
  // 돌아오면 쪽지로 알린다 (손님 쪽은 방장의 편지가 끊긴 것을 보고 따로 알린다)
  let hostHiddenSince = -1;
  let titleBefore: string | null = null;
  const stopHidden = (): void => {
    if (hiddenTimer !== null) clearInterval(hiddenTimer);
    hiddenTimer = null;
  };
  const hostHidden = (hidden: boolean): void => {
    if (hidden) {
      const s = currentSession();
      if (s?.isCoop !== true || !s.run.world.isHost || titleBefore !== null) return;
      hostHiddenSince = performance.now();
      titleBefore = document.title;
      document.title = `${t('coop.toast.hiddenTitle')} · ${titleBefore}`;
      return;
    }
    if (titleBefore === null) return;
    document.title = titleBefore;
    titleBefore = null;
    const away = performance.now() - hostHiddenSince;
    hostHiddenSince = -1;
    if (away >= HOST_HIDDEN_NOTE_MS && currentSession()?.isCoop === true) S.notify(t('coop.toast.hiddenBack'));
  };
  const tickHidden = (): void => {
    if (currentSession()?.isCoop !== true) {
      stopHidden();
      return;
    }
    const now = performance.now();
    let left = Math.min(HIDDEN_CATCHUP, (now - hiddenAt) / 1000);
    hiddenAt = now;
    while (left > 1e-6) {
      const d = Math.min(left, MAX_STEPS * DT);
      if (loop.advance(d) < 0) {
        stopHidden();
        return;
      }
      left -= d;
    }
  };
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') {
      const s = currentSession();
      loop.stop();
      audio.suspend();
      if (s?.isCoop === true) {
        stopHidden();
        hiddenAt = performance.now();
        hiddenTimer = setInterval(tickHidden, 100);
        hostHidden(true);
        return;
      }
      if (s && s.run.phase === 'combat') s.pause();
    } else {
      stopHidden();
      hostHidden(false);
      audio.resume();
      if (currentSession()) {
        loop.resetTime();
        loop.start();
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  offs.push(() => document.removeEventListener('visibilitychange', onVisibility), stopHidden, () => hostHidden(false));

  // 창이 초점을 잃으면(다른 창을 눌렀다) 싸우던 중이면 멈춘다. 화면은 보이므로 루프는 그대로 돈다
  const onBlur = (): void => {
    const s = currentSession();
    if (s && s.run.phase === 'combat' && screen.peek() === 'run' && S.crash.peek() === null) s.pause();
  };
  window.addEventListener('blur', onBlur);
  offs.push(() => window.removeEventListener('blur', onBlur));

  // 온 화면: F. 글을 치는 중이거나, 싸움 중에 F 가 조작에 배정돼 있으면 하지 않는다
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.code !== 'KeyF' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
    const el = ev.target as HTMLElement | null;
    if (el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable)) return;
    const s = currentSession();
    const fighting = s !== null && s.run.phase === 'combat' && !S.paused.peek();
    if (fighting && Object.values(settings().keys).some((codes) => codes.includes('KeyF'))) return;
    toggleFullscreen();
  };
  window.addEventListener('keydown', onKey);
  offs.push(() => window.removeEventListener('keydown', onKey));

  // 기기 배율이 바뀌면 (창을 다른 화면으로 옮겼다, 확대했다) 캔버스를 다시 맞춘다
  let dprQuery: MediaQueryList | null = null;
  const onDpr = (): void => {
    renderer.resize();
    watchDpr();
  };
  function watchDpr(): void {
    dprQuery?.removeEventListener('change', onDpr);
    if (typeof matchMedia !== 'function') return;
    dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    dprQuery.addEventListener('change', onDpr);
  }
  watchDpr();
  offs.push(() => dprQuery?.removeEventListener('change', onDpr));

  return {
    renderer,
    loop,
    canvas,
    current: currentSession,
    destroy() {
      closeRun(null);
      loop.stop();
      for (const off of offs.splice(0)) off();
      renderer.destroy();
      canvas.remove();
    },
  };
}

/** 함께하기에서 탭이 가려진 동안, 타이머가 한 번 깰 때 몰아서 미는 시간의 한도 (초) */
const HIDDEN_CATCHUP = 2;
/** 함께하기의 방장이 탭을 이만큼(ms) 넘게 가렸다가 돌아오면 쪽지로 알린다 */
const HOST_HIDDEN_NOTE_MS = 3000;
/** 쪽지가 닫힌 뒤 시선이 밤손님에게 돌아오는 시간(초) */
const INTRO_EASE_BACK = 0.7;
/** 담는 둘을 화면 가장자리에서 비켜 두는 너비 (월드 단위)의 가장 작은 값: 위는 우두머리 체력바, 아래는 HUD 줄, 옆은 조금 */
const INTRO_PAD_TOP = 80;
const INTRO_PAD_BOTTOM = 95;
const INTRO_PAD_X = 60;

/**
 * 위·아래 가장자리 (월드 단위): HUD 가 실제로 덮는 높이(우두머리 체력바와 그 아래 인장·대사, 좁은 화면의 위 띠 전체)에
 * 조금 더. 화면 크기와 HUD 배율마다 다르므로 그때그때 HUD 배치에서 잰다
 */
function introPads(lay: HudLayout, screenH: number, zoom: number): [number, number] {
  const [top, bottom] = hudInsets(lay, screenH);
  const z = zoom > 0 ? zoom : 1;
  const barFoot = lay.bossBar.y + lay.bossBar.h + 20 * lay.u;
  return [Math.max(INTRO_PAD_TOP, (Math.max(top, barFoot) + 10 * lay.u) / z), Math.max(INTRO_PAD_BOTTOM, (bottom + 10 * lay.u) / z)];
}

/**
 * 우두머리 등장 때 볼 자리: 우두머리의 몸(발에서 머리까지)과 밤손님이 한 화면에 들면 둘을 함께 담는 가운데.
 * 너무 멀면(넓은 싸움터에서는 둘이 한 화면 넘게 떨어져 선다) 쪽지가 소개하는 우두머리를 온몸이 보이게 두고,
 * 거기서 밤손님 쪽으로 최대한 당겨 본다. 쪽지 동안은 싸움이 서 있어 밤손님이 다치지 않고, 닫히면 천천히 돌아온다.
 */
function introFrame(w: WorldView, viewW: number, viewH: number, pads: [number, number] = [INTRO_PAD_TOP, INTRO_PAD_BOTTOM]): { x: number; y: number } | null {
  const b = bossSpot(w);
  if (!b) return null;
  const p = w.localPlayer();
  if (!p) return b;
  // 화면에 담을 상자: 우두머리는 발 자리 위로 몸이 선다(볏·관·뿔 끝까지 둘레의 세 배 남짓), 밤손님은 작다
  const r = b.r;
  const bx0 = b.x - r * 1.2;
  const bx1 = b.x + r * 1.2;
  const by0 = b.y - r * 3.4;
  const by1 = b.y + r * 0.5;
  const px0 = p.x - 40;
  const px1 = p.x + 40;
  const py0 = p.y - 50;
  const py1 = p.y + 25;
  /**
   * 한 축: 둘을 담은 범위가 쓸 수 있는 띠(화면 - 가장자리)에 들면 띠 가운데에. 아니면 우두머리 상자 [b0, b1] 을
   * 밤손님 쪽 띠 끝에 붙인다(우두머리는 온몸이 보이고, 화면은 밤손님 쪽으로 가장 많이 당겨진다)
   */
  const fit = (b0: number, b1: number, m0: number, m1: number, view: number, pad0: number, pad1: number): number => {
    const lo = Math.min(b0, m0);
    const hi = Math.max(b1, m1);
    const room = view - pad0 - pad1;
    if (hi - lo <= room) return (lo + hi) / 2 - (pad0 - pad1) / 2;
    // 밤손님이 뒤(아래·오른쪽)에 있으면 우두머리 앞끝을 띠 앞끝에, 앞에 있으면 우두머리 뒤끝을 띠 뒤끝에
    return m0 >= b0 ? b0 - pad0 + view / 2 : b1 + pad1 - view / 2;
  };
  const x = fit(bx0, bx1, px0, px1, viewW, INTRO_PAD_X, INTRO_PAD_X);
  const y = fit(by0, by1, py0, py1, viewH, pads[0], pads[1]);
  return { x, y };
}

/** 살아 있는 우두머리의 자리와 둘레 (없으면 null) */
function bossSpot(w: WorldView): { x: number; y: number; r: number } | null {
  for (const e of w.enemies) if (e.boss !== null && !e.dead) return { x: e.x, y: e.y, r: e.radius };
  return null;
}

/** 온 화면을 켜고 끈다. 사람의 몸짓(키·누름) 안에서만 부른다. 막힌 곳이면 알린다 */
export function toggleFullscreen(): void {
  const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
  try {
    const on = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    if (on) {
      const exit = doc.exitFullscreen?.bind(doc) ?? doc.webkitExitFullscreen?.bind(doc);
      void exit?.()?.catch(() => undefined);
      return;
    }
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    const req = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
    if (!req) {
      S.notify(t('core.toast.fullscreenNo'));
      return;
    }
    const p = req();
    if (p && typeof p.catch === 'function') p.catch(() => S.notify(t('core.toast.fullscreenNo')));
  } catch {
    S.notify(t('core.toast.fullscreenNo'));
  }
}
