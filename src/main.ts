/**
 * 첫닭 — 들어오는 문. 게임의 조각들을 여기서 한 번씩 만들어 서로에게 넘겨준다.
 *
 * 순서: 색과 종이결 → 입력·소리를 화면 틀에 잇기 → 화면 틀(준비 화면) → (호스트 페이지가 준비되기를 기다린다)
 *       → 글꼴 → 콘텐츠 → 굴(저장) → 그림·판 루프(src/game) → 제목.
 *
 * 무대(#stage)는 싸움 화면(캔버스)이 #app 아래에 깔리는 자리이고, 입력 관리자(input)가 조작을 듣는 곳이다.
 * 이미 이어 둔 것(src/ui/wire.ts): 소리 열기, 화면 소리, 소리 크기, 제목·굴 음악, 패드의 메뉴 신호 → 길잡이,
 * "더 보기", 제목·굴에서 싸움 조작 끄기. 판 안의 일(루프·그림·음악·조작 켜고 끄기·멈춤)은 src/game/game.ts 가 한다.
 *
 * 호스트 페이지(window.claude.hot)가 있으면: ready 를 기다린 뒤 굴을 읽고(굴은 hot.data 를 저장 주머니로 쓴다),
 * snapshot 에 내보내기 부호를 건넨다. 없으면 그냥 지나간다.
 */
import '@/styles/index.css';
import { audio } from '@/audio';
import { installHandlers, screen } from '@/game/bridge';
import { startGame, type Game } from '@/game/game';
import { t } from '@/i18n/ko';
import { PAD_LABEL, createInput } from '@/input';
import { meta } from '@/meta';
import { mountUi } from '@/ui/app';
import { toast } from '@/ui/components/Toast';
import { fontsReady } from '@/ui/fonts';
import { rigPainter } from '@/ui/rigPainter';
import { provideSubjectPainter } from '@/ui/subjects';
import { applyTheme } from '@/ui/theme';
import { wireUi } from '@/ui/wire';

interface HostHot {
  ready?: unknown;
  snapshot?: (fn: () => unknown) => void;
  data?: unknown;
}

const hot = (): HostHot | null => (globalThis as { claude?: { hot?: HostHot } }).claude?.hot ?? null;

/** 호스트 페이지가 준비됐다고 할 때까지 (약속이든 함수든). 오래 걸리면 기다리지 않는다 */
function hostReady(limitMs = 2000): Promise<void> {
  const ready = hot()?.ready;
  if (ready === undefined || ready === null) return Promise.resolve();
  const wait = new Promise<void>((resolve) => {
    try {
      if (typeof ready === 'function') {
        const out = (ready as (cb?: () => void) => unknown)(() => resolve());
        if (out && typeof (out as PromiseLike<unknown>).then === 'function') (out as PromiseLike<unknown>).then(() => resolve(), () => resolve());
        else if ((ready as (...a: unknown[]) => unknown).length === 0) resolve();
      } else if (typeof (ready as PromiseLike<unknown>).then === 'function') {
        (ready as PromiseLike<unknown>).then(() => resolve(), () => resolve());
      } else {
        resolve();
      }
    } catch {
      resolve();
    }
  });
  return Promise.race([wait, new Promise<void>((resolve) => setTimeout(resolve, limitMs))]);
}

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  const stage = document.getElementById('stage') ?? root;

  applyTheme();
  provideSubjectPainter(rigPainter);

  // 설정은 부를 때마다 읽는다: 키를 다시 배정하면 다음 누름부터 따른다
  const input = createInput(stage, {
    keys: () => meta.save.value.settings.keys,
    autoAim: () => meta.save.value.settings.autoAim,
    autoFire: () => meta.save.value.settings.autoFire,
  });
  // 소리 열기·화면 소리·소리 크기·메뉴 신호·"더 보기"를 화면 틀에 잇는다. 제목과 굴에 있는 동안은 싸움 조작이 꺼진다
  wireUi({ audio, input, padDetailLabel: PAD_LABEL.detail });

  // 화면 틀(준비 화면부터). 소리 잠금 풀기는 wireUi 가 몸짓마다 맡는다
  mountUi(root);

  // 글꼴이 올라온 뒤에 글이 보이게 한다. 캔버스에 쓰는 글도 이 뒤로는 바뀌지 않는다
  await Promise.all([fontsReady(), hostReady()]);
  try {
    await import('@/content');
  } catch (err) {
    // 콘텐츠 파일 하나가 잘못돼도 준비 화면에 갇히지는 않는다
    console.error('[첫닭] 콘텐츠를 읽지 못했다', err);
  }

  const devUi = import.meta.env.DEV ? await import('@/ui/dev/harness') : null;
  const devGame = import.meta.env.DEV ? await import('@/game/dev') : null;
  await devUi?.devBefore();
  devGame?.devBeforeLoad();
  try {
    meta.load();
  } catch (err) {
    // 굴을 읽다 던져도 준비 화면에 갇히지 않는다 (굴은 처음 값으로 뜬다)
    console.error('[첫닭] 굴을 읽지 못했다', err);
  }
  try {
    hot()?.snapshot?.(() => ({ save: meta.exportCode() }));
  } catch {
    /* 호스트는 없어도 된다 */
  }

  // 그림판을 세우지 못해도(캔버스를 못 얻었다 등) 제목과 굴은 뜬다. 출발하면 알림만 뜬다
  let game: Game | null = null;
  try {
    game = startGame({ stage, input });
  } catch (err) {
    console.error('[첫닭] 그림판을 세우지 못했다', err);
    const refuse = (): void => toast(t('core.toast.startFailed'));
    installHandlers({ startRun: refuse, continueRun: refuse, quitToHub: () => (screen.value = 'hub') });
  }
  screen.value = 'title';
  devUi?.devAfter();
  if (game) devGame?.installDev(game);
}

boot().catch((err: unknown) => {
  console.error('[첫닭] 문을 열지 못했다', err);
});
