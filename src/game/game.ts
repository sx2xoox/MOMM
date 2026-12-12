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
import { ARENA_MARGIN, HUD_CLEAR } from '@/render/camera';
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
import { LeanDirector } from './lean';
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
      level: t('core.hud.level'),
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
  /** 우두머리 싸움의 시선: 우두머리 쪽으로 기울기 · 등장과 쓰러짐 담기 (lean.ts) */
  const lean = new LeanDirector();
  // 손가락 막대 · 회피 · 고유 재주 단추가 덮는 아래 띠 (CSS 픽셀, 화면 아래끝에서). 쉬는 자리는 화면 크기를 따라 input 이
  // 정하므로 그 자리를 잰다(화면 크기가 바뀔 때만). 손가락으로 하지 않으면 0
  const band = { key: '', px: 0 };
  const touchBand = (): number => {
    if (input.device.peek() !== 'touch') return 0;
    const key = `${window.innerWidth}x${window.innerHeight}`;
    if (key !== band.key) {
      const from = (sel: string): number => {
        const el = document.querySelector<HTMLElement>(sel);
        const layer = el?.offsetParent instanceof HTMLElement ? el.offsetParent : null;
        return el && layer && el.offsetTop > 0 ? Math.max(0, layer.clientHeight - el.offsetTop) : 0;
      };
      const sticks = from('.touch-stick--move');
      band.px = Math.max(sticks, from('.touch-btn--dash'), from('.touch-btn--skill'));
      // 아직 자리를 잡기 전이면 다음 프레임에 다시 잰다
      if (sticks > 0) band.key = key;
    }
    return band.px;
  };
  let leanWorld: WorldView | null = null;
  const loop = new FixedLoop({
    tick: () => currentSession()?.tick(),
    draw: (alpha, dt) => {
      const s = currentSession();
      if (!s) return;
      const w = s.run.world;
      if (s.arenaVisible()) {
        // 우두머리 싸움: 우두머리 쪽으로 시선을 기울이고, 등장 쪽지 동안과 쓰러지는 동안은 우두머리와 밤손님을 한 화면에 담는다
        const cam0 = renderer.renderer.camera;
        if (leanWorld !== w) {
          lean.reset();
          leanWorld = w;
        }
        const lay = renderer.hud.layout();
        const [insTop, insBottom] = screenInsets(lay, cam0.screenH, touchBand());
        const z = cam0.zoom > 0 ? cam0.zoom : 1;
        const focus = lean.update({
          world: w,
          alpha,
          dt,
          view: { viewW: cam0.viewW, viewH: cam0.viewH, pads: introPads(lay, cam0.screenH, cam0.zoom) },
          intro: S.bossIntro.peek() !== null,
          calm: settings().shake <= 0 || reducedMotion(),
          viewTop: -w.arena.h / 2 - Math.max(ARENA_MARGIN, insTop / z + HUD_CLEAR),
        });
        // 위 벽에 붙어 선 우두머리의 머리가 체력바 밑에 들지 않게 카메라가 위로 더 나갈 수 있게 한다(HUD 의 inset 위에 얹는다).
        // HUD 는 배치가 바뀔 때만 inset 을 다시 넣으므로, 여기서 프레임마다 같은 값(바뀌었을 때만 실제로 바뀐다)을 넣는다.
        // 손가락으로 할 때는 아래의 막대 · 단추 띠도 HUD 처럼 비워 둔다(screenInsets)
        cam0.setInsets(insTop + lean.topRoom * z, insBottom);
        renderer.renderer.setFocus(focus, 1);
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
/** 담는 둘을 화면 가장자리에서 비켜 두는 너비 (월드 단위)의 가장 작은 값: 위는 우두머리 체력바, 아래는 HUD 줄, 옆은 조금 */
const INTRO_PAD_TOP = 80;
const INTRO_PAD_BOTTOM = 95;

/**
 * 카메라가 싸움터 밖으로 더 내주는 위·아래 높이 (CSS 픽셀): HUD 와, 손가락으로 할 때는 아래의 막대 · 단추 띠(band).
 * 싸움터 아래 끝에 선 밤손님이 막대 · 단추 밑에 깔리지 않는다. 우두머리 싸움의 시선(introPads)은 이 띠를 넣지 않는다:
 * 좁은 화면에서 위아래로 담을 자리가 너무 줄어 우두머리가 위 HUD 밑에 깔린다(막대는 고리만 그려져 밑이 비친다)
 */
function screenInsets(lay: HudLayout, screenH: number, band: number): [number, number] {
  const [top, bottom] = hudInsets(lay, screenH);
  return [top, Math.max(bottom, band)];
}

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

/** 기기의 "움직임 줄이기" (prefers-reduced-motion). 한 번 만든 질의를 프레임마다 읽는다 */
const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function reducedMotion(): boolean {
  return motionQuery?.matches === true;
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
