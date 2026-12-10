/**
 * 첫닭 — 들어오는 문. 게임의 조각들을 여기서 한 번씩 만들어 서로에게 넘겨준다.
 *
 * 순서: 색과 종이결 → 입력·소리를 화면 틀에 잇기 → 화면 틀(준비 화면) → 글꼴 → 콘텐츠 → 굴(저장) → 제목.
 *
 * 무대(#stage)는 싸움 화면(캔버스)이 #app 아래에 깔릴 자리이고, 입력 관리자(input)가 조작을 듣는 곳이다.
 * 판을 돌리는 쪽(src/game)은 boot() 안의 stage · input 을 넘겨받고, audio('@/audio') · meta('@/meta')는
 * 어디서나 같은 하나를 가져다 쓴다. 이미 이어 둔 것(src/ui/wire.ts): 화면 소리, 소리 크기, 제목·굴 음악,
 * 패드의 메뉴 신호 → 길잡이, "더 보기", 제목·굴에서 싸움 조작 끄기. 판 안에서 켜고 끄는 것과
 * 멈춤('pause' 메뉴 신호)은 게임 쪽이 한다.
 */
import '@/styles/index.css';
import { audio } from '@/audio';
import { screen } from '@/game/bridge';
import { PAD_LABEL, createInput } from '@/input';
import { meta } from '@/meta';
import { mountUi } from '@/ui/app';
import { fontsReady } from '@/ui/fonts';
import { rigPainter } from '@/ui/rigPainter';
import { provideSubjectPainter } from '@/ui/subjects';
import { applyTheme } from '@/ui/theme';
import { wireUi } from '@/ui/wire';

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
  await fontsReady();
  try {
    await import('@/content');
  } catch (err) {
    // 콘텐츠 파일 하나가 잘못돼도 준비 화면에 갇히지는 않는다
    console.error('[첫닭] 콘텐츠를 읽지 못했다', err);
  }

  const dev = import.meta.env.DEV ? await import('@/ui/dev/harness') : null;
  await dev?.devBefore();
  meta.load();
  screen.value = 'title';
  dev?.devAfter();
}

void boot();
